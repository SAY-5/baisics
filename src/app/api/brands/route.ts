import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { logError } from '@/lib/logger';

/**
 * GET /api/brands?q=<query>
 * Returns distinct brand names matching the query, sourced from QuickFoods + FoodsOff.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const q = request.nextUrl.searchParams.get('q')?.trim();
    if (!q || q.length < 2) {
      return NextResponse.json({ brands: [] });
    }

    // Aggregate distinct brands from user's QuickFoods + verified OFF foods
    const results = await prisma.$queryRaw<{ brand: string }[]>`
      SELECT DISTINCT brand FROM (
        (SELECT brand FROM quick_foods
         WHERE user_id = ${session.user.id}::uuid
           AND brand IS NOT NULL
           AND brand ILIKE ${'%' + q + '%'}
         LIMIT 50)
        UNION
        (SELECT brands AS brand FROM foods_off
         WHERE brands IS NOT NULL
           AND brands ILIKE ${'%' + q + '%'}
           AND is_verified = true
         LIMIT 50)
      ) sub
      ORDER BY brand
      LIMIT 20
    `;

    return NextResponse.json({ brands: results.map(r => r.brand) });
  } catch (error) {
    logError('api:brands', error, { query: request.nextUrl.searchParams.get('q') });
    return NextResponse.json({ error: 'Failed to search brands' }, { status: 500 });
  }
}
