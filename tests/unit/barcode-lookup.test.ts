import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

vi.mock('@/auth', () => ({
  auth: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    quickFood: {
      findFirst: vi.fn(),
    },
    foodsOff: {
      findUnique: vi.fn(),
    },
  },
}));

vi.mock('@/utils/security/rateLimit', () => ({
  checkRateLimit: vi.fn(() => ({ ok: true })),
  rateLimitedResponse: vi.fn(() => new Response('Rate limited', { status: 429 })),
}));

// ---------------------------------------------------------------------------
// Imports (after mocks)
// ---------------------------------------------------------------------------

import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { GET } from '@/app/api/foods/barcode/route';

const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockQFFind = prisma.quickFood.findFirst as ReturnType<typeof vi.fn>;
const mockOFFFind = prisma.foodsOff.findUnique as ReturnType<typeof vi.fn>;

vi.spyOn(console, 'error').mockImplementation(() => {});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const USER_ID = 'user-123';

function makeRequest(code: string) {
  const url = `http://localhost:3001/api/foods/barcode?code=${code}`;
  const req = new Request(url, { method: 'GET' });
  // NextRequest needs nextUrl — simulate it
  (req as any).nextUrl = new URL(url);
  return req as any;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('GET /api/foods/barcode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({ user: { id: USER_ID } });
  });

  it('returns 401 when not authenticated', async () => {
    mockAuth.mockResolvedValue(null);
    const res = await GET(makeRequest('012345678'));
    expect(res.status).toBe(401);
  });

  it('returns 400 for invalid barcode (too short)', async () => {
    const res = await GET(makeRequest('123'));
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe('Invalid barcode');
  });

  it('returns QuickFood match first (user barcode)', async () => {
    mockQFFind.mockResolvedValue({
      id: 'qf-1',
      name: 'My Protein Bar',
      brand: 'Brand X',
      calories: 200,
      protein: 20,
      carbs: 25,
      fat: 8,
      servingSize: 1,
      servingUnit: 'bar',
      usageCount: 5,
    });

    const res = await GET(makeRequest('012345678901'));
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.found).toBe(true);
    expect(data.source).toBe('quick_food');
    expect(data.food.name).toBe('My Protein Bar');
    expect(data.food.source).toBe('QUICK_FOOD');
    // Should not query OFF when QuickFood found
    expect(mockOFFFind).not.toHaveBeenCalled();
  });

  it('falls back to OFF when no QuickFood match', async () => {
    mockQFFind.mockResolvedValue(null);
    mockOFFFind.mockResolvedValue({
      id: 'off-1',
      code: '012345678901',
      productName: 'Nutella',
      brands: 'Ferrero',
      caloriesPer100g: 539,
      proteinPer100g: 6.3,
      carbsPer100g: 57.5,
      fatPer100g: 30.9,
      servingSize: '15g',
      servingLabel: '1 tablespoon',
      servingUnit: 'g',
      servingUnitAmount: 15,
      servingDataFlagged: false,
      isVerified: false,
      verifiedServingUnit: null,
      verifiedServingGrams: null,
    });

    const res = await GET(makeRequest('012345678901'));
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.found).toBe(true);
    expect(data.source).toBe('off');
    expect(data.food.name).toBe('Nutella');
    expect(data.food.offCode).toBe('012345678901');
    // Macros should be per-serving (15g), not per-100g
    expect(data.food.calories).toBe(Math.round(539 * 15 / 100));
    expect(data.food.protein).toBe(Math.round(6.3 * 15 / 100));
  });

  it('uses verified serving data when available', async () => {
    mockQFFind.mockResolvedValue(null);
    mockOFFFind.mockResolvedValue({
      id: 'off-2',
      code: '999888777666',
      productName: 'Banana',
      brands: null,
      caloriesPer100g: 89,
      proteinPer100g: 1.1,
      carbsPer100g: 22.8,
      fatPer100g: 0.3,
      servingSize: null,
      servingLabel: null,
      servingUnit: null,
      servingUnitAmount: null,
      servingDataFlagged: false,
      isVerified: true,
      verifiedServingUnit: 'medium',
      verifiedServingGrams: 118,
    });

    const res = await GET(makeRequest('999888777666'));
    const data = await res.json();

    expect(data.food.source).toBe('VERIFIED');
    expect(data.food.isVerified).toBe(true);
    // 89 cal/100g * 118g/100 = ~105 cal
    expect(data.food.calories).toBe(Math.round(89 * 118 / 100));
  });

  it('returns 404 when barcode not found anywhere', async () => {
    mockQFFind.mockResolvedValue(null);
    mockOFFFind.mockResolvedValue(null);

    const res = await GET(makeRequest('000000000000'));
    expect(res.status).toBe(404);
    const data = await res.json();
    expect(data.found).toBe(false);
  });

  it('returns 404 when OFF food has no calorie data', async () => {
    mockQFFind.mockResolvedValue(null);
    mockOFFFind.mockResolvedValue({
      id: 'off-junk',
      code: '111111111111',
      productName: 'Bad Data',
      brands: null,
      caloriesPer100g: null,
      proteinPer100g: null,
      carbsPer100g: null,
      fatPer100g: null,
      isVerified: false,
    });

    const res = await GET(makeRequest('111111111111'));
    expect(res.status).toBe(404);
  });
});
