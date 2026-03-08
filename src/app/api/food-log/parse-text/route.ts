import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/auth';
import { anthropic } from '@/lib/anthropic';
import { checkRateLimit, rateLimitedResponse } from '@/utils/security/rateLimit';
import { parseAIJson, clamp } from '@/lib/ai/parse-helpers';

type ParsedFood = {
  name: string;
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  confidence: 'high' | 'medium' | 'low';
  isApproximate?: boolean;
  source?: 'history' | 'ai';
};

type MealType = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';

type ParseTextResponse = {
  foods: ParsedFood[];
  originalText: string;
  isPreviousDayReference: boolean;
  detectedMeal?: MealType;
};

const QUANTITY_UNITS = 'oz|g|lb|kg|cup|cups|tbsp|tsp|ml|l|piece|pieces|slice|slices|serving|servings|scoop|scoops';
const LEADING_QUANTITY_RE = new RegExp(`^\\d+(\\.\\d+)?\\s*(${QUANTITY_UNITS})s?\\s+`, 'i');
const TRAILING_QUANTITY_RE = new RegExp(`\\s+\\d+(\\.\\d+)?\\s*(${QUANTITY_UNITS})s?\\s*$`, 'i');
const LEADING_NUMBER_RE = /^\d+(\.\d+)?\s+/;

type CandidateItem = { name: string; hasExplicitQuantity: boolean };

// Extract candidate food names from free text.
// Does NOT split on "and" to avoid fragmenting compound names (mac and cheese, etc.).
// Skips items with explicit quantities — those need AI for accurate serving math.
function extractCandidateItems(text: string): CandidateItem[] {
  return text
    .split(/,|;|\n|\+/)
    .map(chunk => {
      const trimmed = chunk.trim();
      const hasExplicitQuantity = LEADING_QUANTITY_RE.test(trimmed) || LEADING_NUMBER_RE.test(trimmed);
      const name = trimmed
        .replace(LEADING_QUANTITY_RE, '')
        .replace(LEADING_NUMBER_RE, '')
        .replace(TRAILING_QUANTITY_RE, '')
        .trim()
        .toLowerCase();
      return { name, hasExplicitQuantity };
    })
    .filter(item => item.name.length > 2)
    .filter((item, i, arr) => arr.findIndex(x => x.name === item.name) === i);
}

// Detect meal type from text using simple regex (no AI needed).
function detectMealFromText(text: string): MealType | undefined {
  const lower = text.toLowerCase();
  if (/for breakfast|this morning|\bbreakfast\b/.test(lower)) return 'BREAKFAST';
  if (/for lunch|at lunch|\blunch\b/.test(lower)) return 'LUNCH';
  if (/for dinner|tonight|for supper|\bdinner\b/.test(lower)) return 'DINNER';
  if (/as a snack|snacking on|\bsnack\b/.test(lower)) return 'SNACK';
  return undefined;
}

type HistoryMatch = {
  candidateName: string;
  name: string;
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

// Match candidate names (without explicit quantities) against user's food history.
// Queries all three sources in parallel, then resolves in priority order.
// Uses one-directional contains match only (DB name contains candidate)
// to avoid false positives like "egg" matching "eggplant".
async function matchFromUserHistory(userId: string, candidates: string[]): Promise<HistoryMatch[]> {
  if (candidates.length === 0) return [];

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  // Fire all three queries in parallel
  const [quickFoods, staples, recentLogs] = await Promise.all([
    prisma.quickFood.findMany({
      where: { userId, OR: candidates.map(c => ({ name: { contains: c, mode: 'insensitive' as const } })) },
      orderBy: { usageCount: 'desc' },
      take: 20,
    }),
    prisma.foodStaple.findMany({
      where: { userId, OR: candidates.map(c => ({ name: { contains: c, mode: 'insensitive' as const } })) },
      take: 20,
    }),
    prisma.foodLogEntry.findMany({
      where: { userId, date: { gte: thirtyDaysAgo }, deletedAt: null, OR: candidates.map(c => ({ name: { contains: c, mode: 'insensitive' as const } })) },
      orderBy: { date: 'desc' },
      take: 30,
    }),
  ]);

  const matches: HistoryMatch[] = [];
  const matched = new Set<string>();

  // Priority order: QuickFood > FoodStaple > recent FoodLogEntry
  for (const candidate of candidates) {
    if (matched.has(candidate)) continue;

    // Only DB-name-contains-candidate (not the reverse) to prevent false positives
    const qf = quickFoods.find(f => f.name.toLowerCase().includes(candidate));
    if (qf) {
      matches.push({ candidateName: candidate, name: qf.name, servingSize: qf.servingSize, servingUnit: qf.servingUnit, calories: qf.calories, protein: qf.protein, carbs: qf.carbs, fat: qf.fat });
      matched.add(candidate);
      continue;
    }

    const st = staples.find(f => f.name.toLowerCase().includes(candidate));
    if (st) {
      matches.push({ candidateName: candidate, name: st.name, servingSize: 1, servingUnit: 'serving', calories: st.calories, protein: st.protein, carbs: st.carbs, fat: st.fat });
      matched.add(candidate);
      continue;
    }

    const rl = recentLogs.find(f => f.name.toLowerCase().includes(candidate));
    if (rl) {
      matches.push({ candidateName: candidate, name: rl.name, servingSize: rl.servingSize, servingUnit: rl.servingUnit, calories: rl.calories, protein: rl.protein, carbs: rl.carbs, fat: rl.fat });
      matched.add(candidate);
    }
  }

  return matches;
}

// POST /api/food-log/parse-text - parses natural language food text
export async function POST(request: NextRequest) {
  try {
    // Rate limit: 20 requests per minute
    const { ok } = checkRateLimit(request, 20, 60_000);
    if (!ok) return rateLimitedResponse();

    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body: { text?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON body' },
        { status: 400 }
      );
    }
    const { text } = body;

    if (!text || typeof text !== 'string') {
      return NextResponse.json(
        { error: 'text field is required' },
        { status: 400 }
      );
    }

    // Input length guards (#423)
    if (text.trim().length < 3) {
      return NextResponse.json(
        { error: 'Text must be at least 3 characters' },
        { status: 400 }
      );
    }
    if (text.length > 2000) {
      return NextResponse.json(
        { error: 'Text must be under 2000 characters' },
        { status: 400 }
      );
    }

    const trimmedText = text.trim().toLowerCase();

    // Check for "same as yesterday" pattern
    const yesterdayPatterns = [
      'same as yesterday',
      'yesterday',
      'same as last night',
      'same thing',
      'repeat yesterday',
      'copy yesterday',
    ];

    const isYesterdayReference = yesterdayPatterns.some(pattern =>
      trimmedText.includes(pattern)
    );

    if (isYesterdayReference) {
      // Fetch previous day's entries
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      yesterday.setHours(0, 0, 0, 0);

      const previousEntries = await prisma.foodLogEntry.findMany({
        where: {
          userId: session.user.id,
          date: yesterday,
        },
        orderBy: { createdAt: 'asc' },
      });

      if (previousEntries.length === 0) {
        return NextResponse.json({
          foods: [],
          originalText: text,
          isPreviousDayReference: true,
          message: 'No entries found from yesterday',
        });
      }

      const foods: ParsedFood[] = previousEntries.map(entry => ({
        name: entry.name,
        servingSize: entry.servingSize,
        servingUnit: entry.servingUnit,
        calories: entry.calories,
        protein: entry.protein,
        carbs: entry.carbs,
        fat: entry.fat,
        confidence: 'high' as const,
      }));

      return NextResponse.json({
        foods,
        originalText: text,
        isPreviousDayReference: true,
      } satisfies ParseTextResponse);
    }

    // History-first matching — check user's saved foods before hitting AI (#435)
    // Only match items without explicit quantities (e.g. "chicken breast" not "12oz chicken")
    // Items with quantities need AI for accurate serving math.
    const candidateItems = extractCandidateItems(trimmedText);
    const historyEligible = candidateItems.filter(item => !item.hasExplicitQuantity).map(item => item.name);
    const quantityItems = candidateItems.filter(item => item.hasExplicitQuantity).map(item => item.name);

    const historyMatches = historyEligible.length > 0
      ? await matchFromUserHistory(session.user.id, historyEligible)
      : [];

    const matchedNames = new Set(historyMatches.map(m => m.candidateName));
    const unmatchedHistoryEligible = historyEligible.filter(c => !matchedNames.has(c));
    // Unmatched = items with quantities (always go to AI) + unmatched history-eligible items
    const unmatchedCandidates = [...quantityItems, ...unmatchedHistoryEligible];

    const historyFoods: ParsedFood[] = historyMatches.map(m => ({
      name: m.name,
      servingSize: m.servingSize,
      servingUnit: m.servingUnit,
      calories: m.calories,
      protein: m.protein,
      carbs: m.carbs,
      fat: m.fat,
      confidence: 'high' as const,
      isApproximate: false,
      source: 'history' as const,
    }));

    // If all candidates matched from history, skip AI entirely
    if (historyMatches.length > 0 && unmatchedCandidates.length === 0) {
      return NextResponse.json({
        foods: historyFoods,
        originalText: text,
        isPreviousDayReference: false,
        detectedMeal: detectMealFromText(trimmedText),
      } satisfies ParseTextResponse);
    }

    // Build AI input — only pass unmatched candidates if we have history matches,
    // otherwise pass the original text unchanged
    const aiInputText = historyMatches.length > 0 && unmatchedCandidates.length > 0
      ? unmatchedCandidates.join(', ')
      : text.trim();

    // System/user prompt split to prevent prompt injection (#423)
    const systemPrompt = `Parse food logging text into structured food data. The user is logging food they ate.

Extract each food item mentioned and estimate nutritional values. Common patterns include:
- "6oz chicken breast" or "chicken breast 6 oz"
- "2 eggs"
- "cup of rice" or "1 cup rice"
- "greek yogurt with honey"
- "protein shake"
- Multiple foods separated by commas, "and", or newlines

Also detect if the user mentioned a specific meal (breakfast, lunch, dinner, or snack).

For each food item, provide your best estimate of macros. Use typical serving sizes if not specified.
If you're uncertain about a food, still provide an estimate but set confidence to "low".

Return ONLY valid JSON (no markdown, no explanation):
{
  "foods": [
    {
      "name": "food name",
      "servingSize": number,
      "servingUnit": "string (oz, g, cup, piece, serving, etc.)",
      "calories": number,
      "protein": number (grams),
      "carbs": number (grams),
      "fat": number (grams),
      "confidence": "high" | "medium" | "low"
    }
  ],
  "detectedMeal": "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK" | null
}

Meal detection:
- "for breakfast", "this morning", "breakfast" → "BREAKFAST"
- "for lunch", "at lunch", "midday" → "LUNCH"
- "for dinner", "tonight", "for supper" → "DINNER"
- "as a snack", "snacking on" → "SNACK"
- If no meal is mentioned, set detectedMeal to null

Confidence levels:
- "high": Common food with clear serving size (e.g., "6oz chicken breast", "2 eggs")
- "medium": Common food but serving size is estimated (e.g., "chicken breast", "some rice")
- "low": Uncommon food, unclear description, or highly variable nutrition

If the text doesn't contain any food items, return: { "foods": [], "detectedMeal": null }`;

    const message = await anthropic.messages.create({
      model: process.env.SONNET_MODEL || 'claude-sonnet-4-20250514',
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: 'user', content: aiInputText }],
    });

    const textContent = message.content[0];
    if (textContent.type !== 'text') {
      return NextResponse.json(
        { error: 'Failed to get text response from AI' },
        { status: 500 }
      );
    }

    let parsed: { foods: ParsedFood[]; detectedMeal?: string | null };
    try {
      parsed = parseAIJson(textContent.text);
    } catch (parseError) {
      console.error('Failed to parse AI response:', parseError, '\nRaw (truncated):', textContent.text.slice(0, 200));
      return NextResponse.json(
        { error: 'Failed to parse AI response. Try rephrasing.' },
        { status: 500 }
      );
    }

    if (!Array.isArray(parsed.foods)) {
      console.error('[food-log/parse-text] AI response missing foods array. Keys:', Object.keys(parsed));
    }

    // Validate, clamp, and normalize response (#423)
    // Cap at 30 items total (history + AI combined)
    const aiFoods: ParsedFood[] = (parsed.foods || []).map(food => ({
      name: String(food.name || 'Unknown food').slice(0, 100),
      servingSize: clamp(Number(food.servingSize) || 1, 0.01, 10000),
      servingUnit: String(food.servingUnit || 'serving').slice(0, 20),
      calories: clamp(Math.round(Number(food.calories) || 0), 0, 10000),
      protein: clamp(Math.round((Number(food.protein) || 0) * 10) / 10, 0, 1000),
      carbs: clamp(Math.round((Number(food.carbs) || 0) * 10) / 10, 0, 1000),
      fat: clamp(Math.round((Number(food.fat) || 0) * 10) / 10, 0, 1000),
      confidence: (['high', 'medium', 'low'].includes(food.confidence)
        ? food.confidence
        : 'medium') as 'high' | 'medium' | 'low',
      isApproximate: true,
      source: 'ai' as const,
    }));

    // Merge history matches (first, higher confidence) with AI results
    const foods: ParsedFood[] = [...historyFoods, ...aiFoods].slice(0, 30);

    // Warn if AI returned foods with all-zero macros
    const zeroMacroCount = foods.filter(
      f => f.calories === 0 && f.protein === 0 && f.carbs === 0 && f.fat === 0
    ).length;
    if (zeroMacroCount > 0) {
      console.warn(
        `[food-log/parse-text] ${zeroMacroCount}/${foods.length} food(s) have all-zero macros`
      );
    }

    // Validate detected meal
    const validMeals: MealType[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];
    const detectedMeal = parsed.detectedMeal && validMeals.includes(parsed.detectedMeal as MealType)
      ? parsed.detectedMeal as MealType
      : undefined;

    return NextResponse.json({
      foods,
      originalText: text,
      isPreviousDayReference: false,
      detectedMeal,
    } satisfies ParseTextResponse);
  } catch (error) {
    console.error('Error parsing food text:', error);

    // Anthropic rate limit — pass through as 429
    if (error && typeof error === 'object' && 'status' in error && (error as { status: number }).status === 429) {
      return NextResponse.json(
        { error: 'AI service rate limited. Please wait a moment and try again.' },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to parse food text' },
      { status: 500 }
    );
  }
}
