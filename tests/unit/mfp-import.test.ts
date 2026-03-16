import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

vi.mock('@/auth', () => ({
  auth: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: vi.fn(),
    quickFood: {
      findMany: vi.fn(),
      createMany: vi.fn(),
    },
  },
}));

vi.mock('@/lib/streaks', () => ({
  updateStreak: vi.fn(),
}));

vi.mock('@/utils/security/rateLimit', () => ({
  checkRateLimit: vi.fn(() => ({ ok: true })),
  rateLimitedResponse: vi.fn(() => new Response('Rate limited', { status: 429 })),
}));

vi.mock('@/lib/anthropic', () => ({
  anthropic: {
    messages: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/ai/parse-helpers', () => ({
  parseAIJson: vi.fn(),
  clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)),
}));

// ---------------------------------------------------------------------------
// Imports (after mocks)
// ---------------------------------------------------------------------------

import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { updateStreak } from '@/lib/streaks';
import { anthropic } from '@/lib/anthropic';
import { parseAIJson } from '@/lib/ai/parse-helpers';
import { POST as parsePost } from '@/app/api/nutrition/import/parse/route';
import { POST as confirmPost } from '@/app/api/nutrition/import/confirm/route';

const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockTransaction = prisma.$transaction as ReturnType<typeof vi.fn>;
const mockQFFind = prisma.quickFood.findMany as ReturnType<typeof vi.fn>;
const mockQFCreateMany = prisma.quickFood.createMany as ReturnType<typeof vi.fn>;
const mockUpdateStreak = updateStreak as ReturnType<typeof vi.fn>;
const mockCreate = anthropic.messages.create as ReturnType<typeof vi.fn>;
const mockParseAIJson = parseAIJson as ReturnType<typeof vi.fn>;

vi.spyOn(console, 'error').mockImplementation(() => {});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const USER_ID = 'user-123';
const FAKE_IMAGE = 'data:image/png;base64,iVBOR==';

function makeParseRequest(body: Record<string, unknown>) {
  const req = new Request('http://localhost:3001/api/nutrition/import/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  // Simulate NextRequest.nextUrl
  (req as any).nextUrl = new URL('http://localhost:3001/api/nutrition/import/parse');
  return req as any;
}

function makeConfirmRequest(body: Record<string, unknown>) {
  const req = new Request('http://localhost:3001/api/nutrition/import/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  (req as any).nextUrl = new URL('http://localhost:3001/api/nutrition/import/confirm');
  return req as any;
}

// ---------------------------------------------------------------------------
// Parse endpoint tests
// ---------------------------------------------------------------------------

describe('POST /api/nutrition/import/parse', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({ user: { id: USER_ID } });
  });

  it('returns 401 when not authenticated', async () => {
    mockAuth.mockResolvedValue(null);
    const res = await parsePost(makeParseRequest({ image: FAKE_IMAGE }));
    expect(res.status).toBe(401);
  });

  it('returns 400 when image is missing', async () => {
    const res = await parsePost(makeParseRequest({}));
    expect(res.status).toBe(400);
  });

  it('parses MFP screenshot into structured items', async () => {
    const mockResult = {
      date: '2026-03-10',
      dateRaw: 'Tuesday, March 10',
      items: [
        { meal: 'BREAKFAST', name: 'Oatmeal', brand: null, servingDescription: '1 cup', calories: 300, protein: 10, carbs: 50, fat: 6, confidence: 'high' },
        { meal: 'LUNCH', name: 'Chicken salad', brand: null, servingDescription: '1 bowl', calories: 450, protein: 35, carbs: 20, fat: 18, confidence: 'high' },
      ],
      dailyTotals: { calories: 750, protein: 45, carbs: 70, fat: 24 },
      warnings: [],
      error: null,
    };

    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(mockResult) }],
    });
    mockParseAIJson.mockReturnValue(mockResult);

    const res = await parsePost(makeParseRequest({ image: FAKE_IMAGE }));
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.date).toBe('2026-03-10');
    expect(data.items).toHaveLength(2);
    expect(data.items[0].name).toBe('Oatmeal');
    expect(data.items[0].meal).toBe('BREAKFAST');
    expect(data.items[1].name).toBe('Chicken salad');
    expect(data.error).toBeNull();
  });

  it('distributes dailyTotals macros when per-item macros are null (MFP free tier)', async () => {
    const mockResult = {
      date: '2026-03-10',
      dateRaw: 'March 10',
      items: [
        { meal: 'BREAKFAST', name: 'Food A', brand: null, servingDescription: null, calories: 300, protein: null, carbs: null, fat: null, confidence: 'medium' },
        { meal: 'LUNCH', name: 'Food B', brand: null, servingDescription: null, calories: 700, protein: null, carbs: null, fat: null, confidence: 'medium' },
      ],
      dailyTotals: { calories: 1000, protein: 100, carbs: 200, fat: 50 },
      warnings: [],
      error: null,
    };

    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(mockResult) }],
    });
    mockParseAIJson.mockReturnValue(mockResult);

    const res = await parsePost(makeParseRequest({ image: FAKE_IMAGE }));
    const data = await res.json();

    // Food A is 300/1000 = 30% of calories
    expect(data.items[0].protein).toBe(Math.round(100 * 0.3));
    expect(data.items[0].carbs).toBe(Math.round(200 * 0.3));
    expect(data.items[0].fat).toBe(Math.round(50 * 0.3));

    // Food B is 700/1000 = 70% of calories
    expect(data.items[1].protein).toBe(Math.round(100 * 0.7));
    expect(data.items[1].carbs).toBe(Math.round(200 * 0.7));
    expect(data.items[1].fat).toBe(Math.round(50 * 0.7));
  });

  it('normalizes invalid meal types to SNACK', async () => {
    const mockResult = {
      date: '2026-03-10',
      dateRaw: 'March 10',
      items: [
        { meal: 'MORNING_SNACK', name: 'Apple', brand: null, servingDescription: null, calories: 80, protein: 0, carbs: 20, fat: 0, confidence: 'high' },
      ],
      dailyTotals: { calories: 80, protein: 0, carbs: 20, fat: 0 },
      warnings: [],
      error: null,
    };

    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(mockResult) }],
    });
    mockParseAIJson.mockReturnValue(mockResult);

    const res = await parsePost(makeParseRequest({ image: FAKE_IMAGE }));
    const data = await res.json();
    expect(data.items[0].meal).toBe('SNACK');
  });

  it('returns error for non-MFP screenshot', async () => {
    const mockResult = {
      date: null, dateRaw: null, items: [],
      dailyTotals: { calories: null, protein: null, carbs: null, fat: null },
      warnings: [], error: 'This is not a food diary screenshot',
    };

    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(mockResult) }],
    });
    mockParseAIJson.mockReturnValue(mockResult);

    const res = await parsePost(makeParseRequest({ image: FAKE_IMAGE }));
    const data = await res.json();
    expect(data.error).toBe('This is not a food diary screenshot');
    expect(data.items).toHaveLength(0);
  });

  it('handles AI JSON parse failure gracefully', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: 'not json' }],
    });
    mockParseAIJson.mockImplementation(() => { throw new Error('JSON parse error'); });

    const res = await parsePost(makeParseRequest({ image: FAKE_IMAGE }));
    const data = await res.json();
    expect(data.error).toBe('Failed to parse AI response as structured data');
  });

  it('returns 500 when Anthropic API throws', async () => {
    mockCreate.mockRejectedValue(new Error('API timeout'));

    const res = await parsePost(makeParseRequest({ image: FAKE_IMAGE }));
    expect(res.status).toBe(500);
  });

  it('handles non-text content block from AI', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'tool_use', id: 'x', name: 'y', input: {} }],
    });

    const res = await parsePost(makeParseRequest({ image: FAKE_IMAGE }));
    const data = await res.json();
    expect(data.error).toBe('Failed to get text response from AI');
    expect(data.items).toHaveLength(0);
  });

  it('handles zero-calorie items with macro distribution without NaN', async () => {
    const mockResult = {
      date: '2026-03-10',
      dateRaw: 'March 10',
      items: [
        { meal: 'SNACK', name: 'Diet Soda', brand: null, servingDescription: null, calories: 0, protein: null, carbs: null, fat: null, confidence: 'high' },
        { meal: 'SNACK', name: 'Water', brand: null, servingDescription: null, calories: 0, protein: null, carbs: null, fat: null, confidence: 'high' },
      ],
      dailyTotals: { calories: 0, protein: 10, carbs: 20, fat: 5 },
      warnings: [],
      error: null,
    };

    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(mockResult) }],
    });
    mockParseAIJson.mockReturnValue(mockResult);

    const res = await parsePost(makeParseRequest({ image: FAKE_IMAGE }));
    const data = await res.json();

    // Should not produce NaN — totalCals falls back to 1, weight = 0/1 = 0
    expect(data.items[0].protein).toBe(0);
    expect(data.items[0].carbs).toBe(0);
    expect(data.items[0].fat).toBe(0);
    expect(Number.isNaN(data.items[0].protein)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Confirm endpoint tests
// ---------------------------------------------------------------------------

describe('POST /api/nutrition/import/confirm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({ user: { id: USER_ID } });
    mockUpdateStreak.mockResolvedValue(undefined);
    mockQFFind.mockResolvedValue([]);
    mockQFCreateMany.mockResolvedValue({ count: 0 });
  });

  it('returns 401 when not authenticated', async () => {
    mockAuth.mockResolvedValue(null);
    const res = await confirmPost(makeConfirmRequest({ entries: [] }));
    expect(res.status).toBe(401);
  });

  it('returns 400 when entries is empty', async () => {
    const res = await confirmPost(makeConfirmRequest({ entries: [] }));
    expect(res.status).toBe(400);
  });

  it('creates food log entries and triggers streak updates', async () => {
    const entries = [
      { date: '2026-03-10', meal: 'BREAKFAST', name: 'Oatmeal', brand: null, servingDescription: '1 cup', calories: 300, protein: 10, carbs: 50, fat: 6 },
      { date: '2026-03-10', meal: 'LUNCH', name: 'Chicken', brand: null, servingDescription: null, calories: 450, protein: 35, carbs: 20, fat: 18 },
      { date: '2026-03-11', meal: 'DINNER', name: 'Salmon', brand: null, servingDescription: '6 oz', calories: 350, protein: 40, carbs: 0, fat: 20 },
    ];

    mockTransaction.mockImplementation(async (fn: Function) => {
      return fn({
        foodLogEntry: {
          createMany: vi.fn().mockResolvedValue({ count: 3 }),
        },
      });
    });

    const res = await confirmPost(makeConfirmRequest({ entries }));
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.success).toBe(true);
    expect(data.entriesCreated).toBe(3);
    expect(data.daysImported).toBe(2);
    expect(mockUpdateStreak).toHaveBeenCalledTimes(2);
  });

  it('auto-creates QuickFoods for 3+ occurrence items', async () => {
    const entries = [
      { date: '2026-03-10', meal: 'BREAKFAST', name: 'Greek Yogurt', brand: 'Fage', servingDescription: null, calories: 100, protein: 17, carbs: 6, fat: 0 },
      { date: '2026-03-11', meal: 'BREAKFAST', name: 'Greek Yogurt', brand: 'Fage', servingDescription: null, calories: 100, protein: 17, carbs: 6, fat: 0 },
      { date: '2026-03-12', meal: 'BREAKFAST', name: 'Greek Yogurt', brand: 'Fage', servingDescription: null, calories: 100, protein: 17, carbs: 6, fat: 0 },
      { date: '2026-03-10', meal: 'LUNCH', name: 'Salad', brand: null, servingDescription: null, calories: 200, protein: 10, carbs: 15, fat: 8 },
    ];

    mockTransaction.mockImplementation(async (fn: Function) => {
      return fn({
        foodLogEntry: {
          createMany: vi.fn().mockResolvedValue({ count: 4 }),
        },
      });
    });

    mockQFFind.mockResolvedValue([]);
    mockQFCreateMany.mockResolvedValue({ count: 1 });

    const res = await confirmPost(makeConfirmRequest({ entries }));
    const data = await res.json();

    expect(data.quickFoodsCreated).toBe(1);
    expect(mockQFCreateMany).toHaveBeenCalledOnce();
  });

  it('skips QuickFood creation if already exists', async () => {
    const entries = [
      { date: '2026-03-10', meal: 'BREAKFAST', name: 'Banana', brand: null, servingDescription: null, calories: 105, protein: 1, carbs: 27, fat: 0 },
      { date: '2026-03-11', meal: 'BREAKFAST', name: 'Banana', brand: null, servingDescription: null, calories: 105, protein: 1, carbs: 27, fat: 0 },
      { date: '2026-03-12', meal: 'BREAKFAST', name: 'Banana', brand: null, servingDescription: null, calories: 105, protein: 1, carbs: 27, fat: 0 },
    ];

    mockTransaction.mockImplementation(async (fn: Function) => {
      return fn({
        foodLogEntry: {
          createMany: vi.fn().mockResolvedValue({ count: 3 }),
        },
      });
    });

    mockQFFind.mockResolvedValue([{ name: 'Banana' }]);

    const res = await confirmPost(makeConfirmRequest({ entries }));
    const data = await res.json();

    expect(data.quickFoodsCreated).toBe(0);
    expect(mockQFCreateMany).not.toHaveBeenCalled();
  });

  it('rejects more than 500 entries', async () => {
    const entries = Array.from({ length: 501 }, (_, i) => ({
      date: '2026-03-10', meal: 'SNACK', name: `Food ${i}`,
      brand: null, servingDescription: null,
      calories: 100, protein: 5, carbs: 10, fat: 3,
    }));

    const res = await confirmPost(makeConfirmRequest({ entries }));
    expect(res.status).toBe(400);
  });

  it('returns 500 when database transaction fails', async () => {
    mockTransaction.mockRejectedValue(new Error('DB connection lost'));

    const entries = [
      { date: '2026-03-10', meal: 'BREAKFAST', name: 'Toast', brand: null, servingDescription: null, calories: 200, protein: 5, carbs: 30, fat: 6 },
    ];

    const res = await confirmPost(makeConfirmRequest({ entries }));
    expect(res.status).toBe(500);
    const data = await res.json();
    expect(data.error).toBe('Failed to import entries');
  });

  it('succeeds even when updateStreak fails (non-fatal)', async () => {
    const entries = [
      { date: '2026-03-10', meal: 'BREAKFAST', name: 'Eggs', brand: null, servingDescription: null, calories: 180, protein: 12, carbs: 1, fat: 12 },
      { date: '2026-03-11', meal: 'LUNCH', name: 'Rice', brand: null, servingDescription: null, calories: 200, protein: 4, carbs: 45, fat: 1 },
    ];

    mockTransaction.mockImplementation(async (fn: Function) => {
      return fn({
        foodLogEntry: {
          createMany: vi.fn().mockResolvedValue({ count: 2 }),
        },
      });
    });

    // First streak update fails, second succeeds
    mockUpdateStreak
      .mockRejectedValueOnce(new Error('streak error'))
      .mockResolvedValueOnce(undefined);

    const res = await confirmPost(makeConfirmRequest({ entries }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.entriesCreated).toBe(2);
  });
});
