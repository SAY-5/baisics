import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { checkRateLimit, rateLimitedResponse } from '@/utils/security/rateLimit';
import { anthropic } from '@/lib/anthropic';
import { parseAIJson, clamp } from '@/lib/ai/parse-helpers';

export type LabelScanResult = {
  name: string | null;
  brand: string | null;
  servingSize: string | null;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  confidence: 'high' | 'medium' | 'low';
  warning: string | null;
  error: string | null;
};

const LABEL_PROMPT = `You are analyzing a photo of a food product. The photo may contain a nutrition facts label, a barcode, both, or the front of a package.

Extract the following from whatever is visible:

Return ONLY valid JSON:
{
  "name": "product name if visible on packaging, else null",
  "brand": "brand name if visible, else null",
  "servingSize": "serving size text as shown (e.g., '1 cup (240ml)', '28g'), else null",
  "calories": number or null,
  "protein": number or null (grams),
  "carbs": number or null (grams),
  "fat": number or null (grams),
  "confidence": "high" | "medium" | "low",
  "warning": "any issues, else null",
  "error": "set ONLY if this is NOT a food product photo at all, else null"
}

Rules:
- Extract per-SERVING values, not per-100g (unless serving = 100g)
- If you see a Nutrition Facts panel, extract directly from it — high confidence
- If you see the front of a package with partial info, extract what's visible — medium confidence
- If the image is blurry but readable, extract and set warning
- If this is not a food product photo at all, set error and null everything else
- Do not include any text outside the JSON object`;

export async function POST(request: NextRequest) {
  try {
    const { ok } = checkRateLimit(request, 10, 60_000);
    if (!ok) return rateLimitedResponse();

    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { image } = body;

    if (!image || typeof image !== 'string') {
      return NextResponse.json({ error: 'Missing or invalid image data' }, { status: 400 });
    }

    if (image.length > 4_000_000) {
      return NextResponse.json({ error: 'Image too large (max 4MB)' }, { status: 413 });
    }

    const base64String = image.includes(',') ? image.split(',')[1] : image;
    const mediaType = image.includes(';')
      ? image.split(';')[0].split(':')[1] as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp'
      : 'image/png';

    const message = await anthropic.messages.create({
      model: process.env.SONNET_MODEL || 'claude-sonnet-4-20250514',
      max_tokens: 512,
      messages: [{
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: mediaType, data: base64String },
          },
          { type: 'text', text: LABEL_PROMPT },
        ],
      }],
    });

    const textContent = message.content[0];
    if (textContent.type !== 'text') {
      return NextResponse.json({
        name: null, brand: null, servingSize: null,
        calories: null, protein: null, carbs: null, fat: null,
        confidence: 'low', warning: null, error: 'Failed to get text response from AI',
      } satisfies LabelScanResult);
    }

    try {
      const parsed = parseAIJson<LabelScanResult>(textContent.text);
      const result: LabelScanResult = {
        name: parsed.name || null,
        brand: parsed.brand || null,
        servingSize: parsed.servingSize || null,
        calories: parsed.calories != null ? clamp(Math.round(parsed.calories), 0, 10000) : null,
        protein: parsed.protein != null ? clamp(Math.round(parsed.protein), 0, 1000) : null,
        carbs: parsed.carbs != null ? clamp(Math.round(parsed.carbs), 0, 1000) : null,
        fat: parsed.fat != null ? clamp(Math.round(parsed.fat), 0, 1000) : null,
        confidence: parsed.confidence || 'medium',
        warning: parsed.warning || null,
        error: parsed.error || null,
      };
      return NextResponse.json(result);
    } catch (parseError) {
      console.error('Label scan: AI response parsing failed:', parseError, 'Raw prefix:', textContent.text.slice(0, 300));
      return NextResponse.json({
        name: null, brand: null, servingSize: null,
        calories: null, protein: null, carbs: null, fat: null,
        confidence: 'low', warning: null, error: 'Failed to parse AI response',
      } satisfies LabelScanResult);
    }
  } catch (error) {
    console.error('Error in label scan route:', error);
    return NextResponse.json({ error: 'Label scan failed' }, { status: 500 });
  }
}
