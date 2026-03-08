import { NextRequest, NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { prisma } from '@/lib/prisma';
import { NutritionSource } from '@prisma/client';

// Environment variables required:
//   CHECKIN_TOKEN_SECRET — HMAC-SHA256 key for one-tap email links
//   NEXT_PUBLIC_APP_URL  — base URL (e.g. https://baisics.app)

type CheckInLevel = 'struggled' | 'on_track' | 'nailed_it';

// Calorie multipliers applied to the user's daily target
const LEVEL_MULTIPLIERS: Record<CheckInLevel, number> = {
  struggled: 0.5,
  on_track: 0.8,
  nailed_it: 1.0,
};

function generateToken(userId: string, date: string, level: string): string {
  const secret = process.env.CHECKIN_TOKEN_SECRET;
  if (!secret) throw new Error('CHECKIN_TOKEN_SECRET not configured');
  return createHmac('sha256', secret)
    .update(`${userId}:${date}:${level}`)
    .digest('hex');
}

function verifyToken(userId: string, date: string, level: string, token: string): boolean {
  try {
    const expected = generateToken(userId, date, level);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(token, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://baisics.app';
  const { searchParams } = new URL(request.url);

  const date = searchParams.get('date');
  const level = searchParams.get('level') as CheckInLevel | null;
  const userId = searchParams.get('userId');
  const token = searchParams.get('token');

  // Validate required params
  if (!date || !level || !userId || !token) {
    return NextResponse.redirect(`${appUrl}/nutrition?checkin=error&reason=missing_params`);
  }

  // Validate level value
  if (!['struggled', 'on_track', 'nailed_it'].includes(level)) {
    return NextResponse.redirect(`${appUrl}/nutrition?checkin=error&reason=invalid_level`);
  }

  // Validate date format (YYYY-MM-DD)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.redirect(`${appUrl}/nutrition?checkin=error&reason=invalid_date`);
  }

  // Verify HMAC token
  if (!verifyToken(userId, date, level, token)) {
    return NextResponse.redirect(`${appUrl}/nutrition?checkin=error&reason=invalid_token`);
  }

  try {
    // Fetch user to confirm they exist and get nutrition target
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user) {
      return NextResponse.redirect(`${appUrl}/nutrition?checkin=error&reason=user_not_found`);
    }

    // Look up user's active nutrition plan — check direct (standalone) and program-linked plans
    const nutritionPlan = await prisma.nutritionPlan.findFirst({
      where: {
        OR: [
          { userId, endDate: null },
          { program: { createdBy: userId }, endDate: null },
        ],
      },
      orderBy: { effectiveDate: 'desc' },
      select: {
        dailyCalories: true,
        proteinGrams: true,
        carbGrams: true,
        fatGrams: true,
      },
    });

    // Fallback target if no nutrition plan exists
    const targetCalories = nutritionPlan?.dailyCalories ?? 2000;
    const targetProtein = nutritionPlan?.proteinGrams ?? 150;
    const targetCarbs = nutritionPlan?.carbGrams ?? 200;
    const targetFat = nutritionPlan?.fatGrams ?? 65;

    const multiplier = LEVEL_MULTIPLIERS[level];
    const loggedCalories = Math.round(targetCalories * multiplier);
    const loggedProtein = Math.round(targetProtein * multiplier);
    const loggedCarbs = Math.round(targetCarbs * multiplier);
    const loggedFat = Math.round(targetFat * multiplier);

    // Parse date to start-of-day UTC date object
    const [year, month, day] = date.split('-').map(Number);
    const logDate = new Date(Date.UTC(year, month - 1, day));

    // Write nutrition log — no-op if already logged for that day (idempotent)
    try {
      await prisma.nutritionLog.create({
        data: {
          userId,
          date: logDate,
          protein: loggedProtein,
          carbs: loggedCarbs,
          fats: loggedFat,
          calories: loggedCalories,
          source: NutritionSource.MANUAL,
          notes: `Quick check-in (${level.replace('_', ' ')}) — logged via email nudge`,
        },
      });
    } catch (e: unknown) {
      // P2002 = unique constraint — already logged for this day, safe to ignore
      if (!e || typeof e !== 'object' || !('code' in e) || (e as { code: string }).code !== 'P2002') throw e;
    }

    // Redirect to nutrition page for that date with success indicator
    return NextResponse.redirect(
      `${appUrl}/nutrition?date=${date}&checkin=success&level=${level}`
    );
  } catch (error) {
    console.error('[check-in-redirect] Error saving check-in:', error);
    return NextResponse.redirect(`${appUrl}/nutrition?checkin=error&reason=server_error`);
  }
}

// Export token generator for use in cron job
