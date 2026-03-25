import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { logError } from '@/lib/logger';

/**
 * POST /api/brands/review
 * Flags a new brand name for admin review.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body: { brandName?: string; foodName?: string };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const { brandName, foodName } = body;
    if (!brandName || typeof brandName !== 'string') {
      return NextResponse.json({ error: 'Missing brandName' }, { status: 400 });
    }

    const trimmedBrand = brandName.trim().slice(0, 200);
    if (!trimmedBrand) {
      return NextResponse.json({ error: 'Missing brandName' }, { status: 400 });
    }
    const trimmedFood = typeof foodName === 'string' ? foodName.trim().slice(0, 300) : null;

    // Skip if this exact brand was already submitted by this user
    const existing = await prisma.pendingBrandReview.findFirst({
      where: {
        brandName: trimmedBrand,
        userId: session.user.id,
        status: 'pending',
      },
    });

    if (!existing) {
      await prisma.pendingBrandReview.create({
        data: {
          brandName: trimmedBrand,
          userId: session.user.id,
          foodName: trimmedFood,
        },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    logError('api:brands-review', error);
    return NextResponse.json({ error: 'Failed to submit brand for review' }, { status: 500 });
  }
}
