import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { anthropic } from '@/lib/anthropic';
import { unifiedSearch } from '@/lib/food-search/unified-search';
import { parseAIJson, clamp } from '@/lib/ai/parse-helpers';
import { checkRateLimit, rateLimitedResponse } from '@/utils/security/rateLimit';
import type { ParsedRecipeIngredient, ParseRecipeResponse } from '@/types/recipe';

const MAX_URL_LENGTH = 500;
const MAX_CONCURRENT_SEARCHES = 5;
const MAX_PAGE_TEXT_CHARS = 3000;
const FETCH_TIMEOUT_MS = 10_000;

// SSRF protection — block private/loopback IP ranges
function isPrivateIP(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost') return true;

  const ipv4 = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const parts = ipv4.slice(1).map(Number);
    const a = parts[0];
    const b = parts[1];
    if (a === 127) return true;                          // loopback
    if (a === 10) return true;                           // 10.x.x.x
    if (a === 172 && b >= 16 && b <= 31) return true;   // 172.16.0.0/12
    if (a === 192 && b === 168) return true;             // 192.168.x.x
    if (a === 169 && b === 254) return true;             // link-local
    if (a === 0) return true;
  }

  if (lower === '::1' || lower.startsWith('fe80:')) return true;
  return false;
}

function validateUrl(raw: string): { ok: true; url: URL } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'string') return { ok: false, error: 'url is required' };
  if (raw.length > MAX_URL_LENGTH) {
    return { ok: false, error: `URL must be under ${MAX_URL_LENGTH} characters` };
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: 'Invalid URL' };
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are allowed' };
  }

  if (isPrivateIP(url.hostname)) {
    return { ok: false, error: 'That URL is not allowed' };
  }

  return { ok: true, url };
}

/** Extract JSON-LD blocks from HTML and return the first schema.org Recipe object found */
function extractJsonLdRecipe(html: string): Record<string, unknown> | null {
  const scriptRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptRe.exec(html)) !== null) {
    try {
      const raw = JSON.parse(match[1]);
      const candidates: unknown[] = Array.isArray(raw) ? raw : [raw];
      for (const candidate of candidates) {
        if (!candidate || typeof candidate !== 'object') continue;
        const obj = candidate as Record<string, unknown>;
        // Handle @graph wrappers
        if (Array.isArray(obj['@graph'])) {
          const graphItem = (obj['@graph'] as unknown[]).find(
            g => g && typeof g === 'object' && (g as Record<string, unknown>)['@type'] === 'Recipe'
          );
          if (graphItem) return graphItem as Record<string, unknown>;
        }
        const type = obj['@type'];
        if (type === 'Recipe' || (Array.isArray(type) && (type as string[]).includes('Recipe'))) {
          return obj;
        }
      }
    } catch {
      // Malformed JSON-LD — skip
    }
  }
  return null;
}

/** Strip HTML tags to plain text for fallback parsing */
function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type AIParsedIngredient = {
  name: string;
  quantity: number;
  unit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

type AIParseResult = {
  ingredients: AIParsedIngredient[];
  suggestedName: string | null;
  detectedServings: number | null;
};

const SYSTEM_PROMPT = `You are a recipe ingredient parser. Given a recipe description or ingredient list, extract each ingredient with its quantity, unit, and estimated nutritional values.

Return ONLY valid JSON (no markdown, no explanation) in this format:
{
  "ingredients": [
    {
      "name": "ingredient name",
      "quantity": number,
      "unit": "string (oz, g, cup, piece, slice, tbsp, etc.)",
      "calories": number,
      "protein": number,
      "carbs": number,
      "fat": number
    }
  ],
  "suggestedName": "string or null",
  "detectedServings": number or null
}

Guidelines:
- Use common ingredient names (e.g., "eggs" not "chicken eggs, grade A large")
- If quantity is unspecified, estimate a typical amount
- Use the most natural unit for each ingredient
- Macros should reflect the specified quantity, not per 100g
- Suggest a short, appealing recipe name
- If serving count is mentioned (e.g., "makes 4 servings"), extract it
- If the text does not contain food items, return: { "ingredients": [], "suggestedName": null, "detectedServings": null }`;

function validateParsedOutput(raw: AIParseResult): AIParseResult {
  const ingredients = (Array.isArray(raw.ingredients) ? raw.ingredients : []).map(ing => ({
    name: String(ing.name || 'Unknown').slice(0, 100),
    quantity: clamp(Number(ing.quantity) || 1, 0.01, 10000),
    unit: String(ing.unit || 'serving').slice(0, 20),
    calories: clamp(Math.round(Number(ing.calories) || 0), 0, 10000),
    protein: clamp(Number(ing.protein) || 0, 0, 1000),
    carbs: clamp(Number(ing.carbs) || 0, 0, 1000),
    fat: clamp(Number(ing.fat) || 0, 0, 1000),
  }));

  return {
    ingredients,
    suggestedName: typeof raw.suggestedName === 'string' ? raw.suggestedName.slice(0, 100) : null,
    detectedServings:
      typeof raw.detectedServings === 'number' &&
      raw.detectedServings > 0 &&
      raw.detectedServings <= 100
        ? Math.round(raw.detectedServings)
        : null,
  };
}

function convertToGrams(quantity: number, unit: string): number | null {
  const u = unit.toLowerCase().trim();
  const gramsMap: Record<string, number> = {
    g: 1, gram: 1, grams: 1,
    oz: 28.35, ounce: 28.35, ounces: 28.35,
    lb: 453.6, lbs: 453.6, pound: 453.6, pounds: 453.6,
    kg: 1000, kilogram: 1000,
  };
  return gramsMap[u] !== undefined ? quantity * gramsMap[u] : null;
}

function isGramBasedUnit(unit: string): boolean {
  return ['g', 'gram', 'grams', 'oz', 'ounce', 'ounces'].includes(unit.toLowerCase().trim());
}

async function mapWithConcurrency<T, R>(
  items: T[],
  fn: (item: T) => Promise<R>,
  limit: number
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function POST(request: NextRequest) {
  try {
    // Rate limit: 10 requests per minute (stricter than parse-text — involves external fetches)
    const { ok } = checkRateLimit(request, 10, 60_000);
    if (!ok) return rateLimitedResponse();

    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body: { url?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const validation = validateUrl(String(body.url ?? ''));
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const { url } = validation;

    // Fetch the recipe page
    let html: string;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      const res = await fetch(url.toString(), {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; Baisics/1.0; +https://baisics.app)',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        return NextResponse.json(
          { error: "Couldn't reach that URL. Check the address and try again." },
          { status: 422 }
        );
      }

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('html')) {
        return NextResponse.json(
          { error: "That URL doesn't appear to be a recipe page." },
          { status: 422 }
        );
      }

      html = await res.text();
    } catch (fetchErr) {
      if (fetchErr instanceof DOMException && fetchErr.name === 'AbortError') {
        return NextResponse.json(
          { error: 'The recipe page took too long to load. Try again.' },
          { status: 422 }
        );
      }
      console.error('[parse-url] fetch error:', fetchErr);
      return NextResponse.json(
        { error: "Couldn't reach that URL. Check the address and try again." },
        { status: 422 }
      );
    }

    // Try schema.org JSON-LD first
    const jsonLd = extractJsonLdRecipe(html);

    let aiInputText: string;
    let recipeNameHint: string | null = null;
    let servingsHint: number | null = null;

    if (jsonLd) {
      const ingredientList = jsonLd['recipeIngredient'];
      const nameRaw = jsonLd['name'];
      const yieldRaw = jsonLd['recipeYield'];

      if (typeof nameRaw === 'string') recipeNameHint = nameRaw.slice(0, 100);

      if (yieldRaw !== null && yieldRaw !== undefined) {
        const yieldStr = Array.isArray(yieldRaw) ? String(yieldRaw[0]) : String(yieldRaw);
        const yieldNum = parseInt(yieldStr, 10);
        if (!isNaN(yieldNum) && yieldNum > 0 && yieldNum <= 100) {
          servingsHint = yieldNum;
        }
      }

      if (Array.isArray(ingredientList) && ingredientList.length > 0) {
        const ingredientStrings = (ingredientList as unknown[])
          .map(i => String(i).trim())
          .filter(s => s.length > 0)
          .slice(0, 50)
          .join('\n');

        aiInputText = recipeNameHint
          ? `Recipe: ${recipeNameHint}\n\nIngredients:\n${ingredientStrings}`
          : `Ingredients:\n${ingredientStrings}`;
      } else {
        // JSON-LD found but no ingredients array — fall back to page text
        aiInputText = stripHtml(html).slice(0, MAX_PAGE_TEXT_CHARS);
      }
    } else {
      // No JSON-LD — pass page text to AI
      aiInputText = stripHtml(html).slice(0, MAX_PAGE_TEXT_CHARS);
    }

    if (!aiInputText.trim()) {
      return NextResponse.json(
        { error: "Couldn't find recipe data. Try copying the ingredients directly." },
        { status: 422 }
      );
    }

    // Parse with Claude
    let parsed: AIParseResult;
    try {
      const message = await anthropic.messages.create({
        model: process.env.SONNET_MODEL || 'claude-sonnet-4-20250514',
        max_tokens: 2048,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: aiInputText }],
      });

      const textContent = message.content?.[0];
      if (!textContent || textContent.type !== 'text') {
        throw new Error('No text response from AI');
      }

      const raw = parseAIJson<AIParseResult>(textContent.text);
      parsed = validateParsedOutput(raw);
    } catch (aiErr) {
      console.error('[parse-url] AI parse error:', aiErr);
      return NextResponse.json(
        { error: "Couldn't find recipe data. Try copying the ingredients directly." },
        { status: 422 }
      );
    }

    // Prefer schema.org name/servings over AI guesses when available
    if (recipeNameHint && !parsed.suggestedName) {
      parsed = { ...parsed, suggestedName: recipeNameHint };
    }
    if (servingsHint && !parsed.detectedServings) {
      parsed = { ...parsed, detectedServings: servingsHint };
    }

    const aiIngredients = parsed.ingredients.slice(0, 15);

    if (aiIngredients.length === 0) {
      return NextResponse.json(
        { error: "Couldn't find recipe data. Try copying the ingredients directly." },
        { status: 422 }
      );
    }

    // Enrich each ingredient with DB lookup (same as parse-text route)
    const ingredients: ParsedRecipeIngredient[] = await mapWithConcurrency(
      aiIngredients,
      async (ingredient): Promise<ParsedRecipeIngredient> => {
        try {
          const { results } = await unifiedSearch(ingredient.name, {
            userId: session.user!.id,
            pageSize: 1,
            skipOffFallback: true,
          });

          if (results.length > 0) {
            const match = results[0];
            const dbServingSize = match.servingSize || 100;
            const dbServingUnit = match.servingUnit || 'g';
            const aiGrams = convertToGrams(ingredient.quantity, ingredient.unit);
            if (aiGrams !== null && isGramBasedUnit(dbServingUnit)) {
              const scale = aiGrams / dbServingSize;
              return {
                name: match.name,
                quantity: ingredient.quantity,
                unit: ingredient.unit,
                calories: Math.round(match.calories * scale),
                protein: Math.round(match.protein * scale * 10) / 10,
                carbs: Math.round(match.carbs * scale * 10) / 10,
                fat: Math.round(match.fat * scale * 10) / 10,
                source: 'database',
              };
            }
          }
        } catch (err) {
          console.error(`[parse-url] DB lookup failed for "${ingredient.name}":`, err);
        }

        return {
          name: ingredient.name,
          quantity: ingredient.quantity,
          unit: ingredient.unit,
          calories: Math.round(ingredient.calories),
          protein: Math.round(ingredient.protein * 10) / 10,
          carbs: Math.round(ingredient.carbs * 10) / 10,
          fat: Math.round(ingredient.fat * 10) / 10,
          source: 'ai_estimated',
        };
      },
      MAX_CONCURRENT_SEARCHES
    );

    return NextResponse.json({
      ingredients,
      suggestedName: parsed.suggestedName,
      detectedServings: parsed.detectedServings,
      originalText: url.toString(),
    } satisfies ParseRecipeResponse);
  } catch (error: unknown) {
    console.error('[parse-url] Unexpected error:', error);

    if (
      error &&
      typeof error === 'object' &&
      'status' in error &&
      (error as { status: number }).status === 429
    ) {
      return NextResponse.json(
        { error: 'AI service rate limited. Please wait a moment and try again.' },
        { status: 429 }
      );
    }

    return NextResponse.json({ error: 'Failed to parse recipe URL' }, { status: 500 });
  }
}
