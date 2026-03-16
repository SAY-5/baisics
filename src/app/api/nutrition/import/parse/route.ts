import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { checkRateLimit, rateLimitedResponse } from '@/utils/security/rateLimit';
import { anthropic } from '@/lib/anthropic';
import { parseAIJson, clamp } from '@/lib/ai/parse-helpers';

export type MFPParsedItem = {
  meal: 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';
  name: string;
  brand: string | null;
  servingDescription: string | null;
  calories: number;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  confidence: 'high' | 'medium' | 'low';
};

export type MFPParseResult = {
  date: string | null;
  dateRaw: string | null;
  items: MFPParsedItem[];
  dailyTotals: {
    calories: number | null;
    protein: number | null;
    carbs: number | null;
    fat: number | null;
  };
  warnings: string[];
  error: string | null;
};

const SYSTEM_PROMPT = `You are parsing a MyFitnessPal food diary screenshot. Extract every individual food item visible.

The screenshot may show:
- A date at the top of the screen (e.g., "Tuesday, March 5, 2026" or "Mar 5" or "Yesterday")
- Meal sections: Breakfast, Lunch, Dinner, Snacks (sometimes "Morning Snack", "Afternoon Snack")
- Per item: food name (sometimes with brand), serving description, and calorie count
- Per-meal totals row
- Daily totals row at the bottom
- The app may be in light mode (white bg) or dark mode (dark bg)

Return ONLY valid JSON with this structure:
{
  "date": "YYYY-MM-DD" or null,
  "dateRaw": "the exact date text visible in the screenshot",
  "items": [
    {
      "meal": "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK",
      "name": "food name as shown",
      "brand": "brand name if visible, else null",
      "servingDescription": "serving text as shown (e.g., '1 cup, cooked')",
      "calories": number,
      "protein": number or null,
      "carbs": number or null,
      "fat": number or null,
      "confidence": "high" | "medium" | "low"
    }
  ],
  "dailyTotals": {
    "calories": number or null,
    "protein": number or null,
    "carbs": number or null,
    "fat": number or null
  },
  "warnings": ["any issues: partial screenshot, cut-off items, unreadable text, etc."],
  "error": null or "string if this is NOT a food diary screenshot or is completely unreadable"
}

Rules:
- Extract INDIVIDUAL food items, NOT meal totals. Skip "Totals" rows.
- If macros (P/C/F) are not visible per item (MFP free tier only shows calories), set them to null.
  The dailyTotals object may still have them from the daily summary row.
- If the date is relative ("Yesterday", "Today"), set date to null and put the raw text in dateRaw.
  The client will resolve relative dates.
- Meal type: normalize "Morning Snack" / "Afternoon Snack" / "Evening Snack" to "SNACK".
- Dark mode and light mode both work — focus on text content, not colors.
- If items are partially cut off at the bottom, extract what is visible and add a warning.
- Set confidence per item: "high" = clearly readable; "medium" = partially obscured or estimated;
  "low" = guessing from blurry/cut text.
- If this is not a food diary screenshot at all, set error and return empty items.`;

const VALID_MEALS = new Set(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']);

function postProcess(raw: MFPParseResult): MFPParseResult {
  const items = (raw.items || []).map((item) => {
    const meal = VALID_MEALS.has(item.meal) ? item.meal : 'SNACK';
    return {
      ...item,
      meal: meal as MFPParsedItem['meal'],
      calories: clamp(Math.round(item.calories || 0), 0, 10000),
      protein: item.protein != null ? clamp(Math.round(item.protein), 0, 1000) : null,
      carbs: item.carbs != null ? clamp(Math.round(item.carbs), 0, 1000) : null,
      fat: item.fat != null ? clamp(Math.round(item.fat), 0, 1000) : null,
      confidence: item.confidence || 'medium',
    };
  });

  // If per-item macros are null but dailyTotals has them, distribute proportionally
  const totals = raw.dailyTotals || { calories: null, protein: null, carbs: null, fat: null };
  const allItemsMissingMacros = items.length > 0 && items.every(
    (i) => i.protein === null && i.carbs === null && i.fat === null
  );

  if (allItemsMissingMacros && totals.protein != null && totals.carbs != null && totals.fat != null) {
    const totalCals = items.reduce((sum, i) => sum + i.calories, 0) || 1;
    for (const item of items) {
      const weight = item.calories / totalCals;
      item.protein = Math.round((totals.protein!) * weight);
      item.carbs = Math.round((totals.carbs!) * weight);
      item.fat = Math.round((totals.fat!) * weight);
    }
  }

  return {
    ...raw,
    items,
    dailyTotals: totals,
    warnings: raw.warnings || [],
    error: raw.error || null,
  };
}

export async function POST(request: NextRequest) {
  try {
    // Rate limit: 10 parses per minute (sequential processing)
    const { ok } = checkRateLimit(request, 10, 60_000);
    if (!ok) return rateLimitedResponse();

    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { image } = body;

    if (!image || typeof image !== 'string') {
      return NextResponse.json(
        { error: 'Missing or invalid image data' },
        { status: 400 }
      );
    }

    if (image.length > 2_000_000) {
      return NextResponse.json(
        { error: 'Image too large. Please use a smaller screenshot.' },
        { status: 400 }
      );
    }

    // Extract base64 data and media type
    const base64String = image.includes(',') ? image.split(',')[1] : image;
    const mediaType = image.includes(';')
      ? image.split(';')[0].split(':')[1] as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp'
      : 'image/png';

    const message = await anthropic.messages.create({
      model: process.env.SONNET_MODEL || 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      messages: [{
        role: 'user',
        content: [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: mediaType,
              data: base64String,
            },
          },
          { type: 'text', text: SYSTEM_PROMPT },
        ],
      }],
    });

    const textContent = message.content[0];
    if (textContent.type !== 'text') {
      return NextResponse.json({
        date: null,
        dateRaw: null,
        items: [],
        dailyTotals: { calories: null, protein: null, carbs: null, fat: null },
        warnings: [],
        error: 'Failed to get text response from AI',
      } satisfies MFPParseResult);
    }

    try {
      const parsed = parseAIJson<MFPParseResult>(textContent.text);
      const result = postProcess(parsed);
      return NextResponse.json(result);
    } catch (parseError) {
      console.error('MFP parse: AI response parsing failed:', parseError, 'Raw prefix:', textContent.text.slice(0, 300));
      return NextResponse.json({
        date: null,
        dateRaw: null,
        items: [],
        dailyTotals: { calories: null, protein: null, carbs: null, fat: null },
        warnings: [],
        error: 'Failed to parse AI response as structured data',
      } satisfies MFPParseResult);
    }
  } catch (error) {
    console.error('Error in MFP import parse route:', error);
    return NextResponse.json(
      { error: 'Failed to parse screenshot' },
      { status: 500 }
    );
  }
}
