import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { checkRateLimit, rateLimitedResponse } from '@/utils/security/rateLimit';
import type { UnifiedFoodResult } from '@/lib/food-search/types';

/**
 * GET /api/foods/barcode?code=012345678
 *
 * Lookup order:
 * 1. User's QuickFoods by barcode (personal, previously scanned)
 * 2. FoodsOff by code (community OFF database, 1.4M+ foods)
 *
 * Returns UnifiedFoodResult or 404.
 */
export async function GET(request: NextRequest) {
  try {
    const { ok } = checkRateLimit(request, 30, 60_000);
    if (!ok) return rateLimitedResponse();

    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const code = request.nextUrl.searchParams.get('code');
    if (!code || !/^\d{6,14}$/.test(code)) {
      return NextResponse.json({ error: 'Invalid barcode' }, { status: 400 });
    }

    // 1. Check user's QuickFoods first (previously scanned barcodes)
    const quickFood = await prisma.quickFood.findFirst({
      where: {
        userId: session.user.id,
        barcode: code,
      },
    });

    if (quickFood) {
      const result: UnifiedFoodResult = {
        id: quickFood.id,
        name: quickFood.name,
        brand: quickFood.brand || undefined,
        calories: quickFood.calories,
        protein: quickFood.protein,
        carbs: quickFood.carbs,
        fat: quickFood.fat,
        source: 'QUICK_FOOD',
        servingSize: quickFood.servingSize,
        servingUnit: quickFood.servingUnit,
        usageCount: quickFood.usageCount,
      };
      return NextResponse.json({ found: true, source: 'quick_food', food: result });
    }

    // 2. Check OFF database
    const offFood = await prisma.foodsOff.findUnique({
      where: { code },
    });

    if (offFood && offFood.caloriesPer100g != null) {
      // Use verified serving data if available, otherwise fall back to per-100g
      const hasVerifiedServing = offFood.verifiedServingGrams && offFood.verifiedServingUnit;
      const servingGrams = hasVerifiedServing
        ? offFood.verifiedServingGrams!
        : offFood.servingUnitAmount
          ? Number(offFood.servingUnitAmount)
          : 100;
      const servingLabel = hasVerifiedServing
        ? offFood.verifiedServingUnit!
        : offFood.servingLabel || '100g';

      const factor = servingGrams / 100;

      const result: UnifiedFoodResult = {
        id: offFood.id,
        name: offFood.productName,
        brand: offFood.brands || undefined,
        calories: Math.round((offFood.caloriesPer100g || 0) * factor),
        protein: Math.round((offFood.proteinPer100g || 0) * factor),
        carbs: Math.round((offFood.carbsPer100g || 0) * factor),
        fat: Math.round((offFood.fatPer100g || 0) * factor),
        source: offFood.isVerified ? 'VERIFIED' : 'OPEN_FOOD_FACTS',
        offCode: offFood.code,
        isVerified: offFood.isVerified,
        servingLabel,
        servingDbUnit: offFood.servingUnit || undefined,
        servingDbUnitAmount: servingGrams,
        verifiedServingUnit: offFood.verifiedServingUnit || undefined,
        verifiedServingGrams: offFood.verifiedServingGrams || undefined,
      };
      return NextResponse.json({ found: true, source: 'off', food: result });
    }

    // Not found
    return NextResponse.json({ found: false, code }, { status: 404 });
  } catch (error) {
    console.error('Error in barcode lookup:', error);
    return NextResponse.json({ error: 'Barcode lookup failed' }, { status: 500 });
  }
}
