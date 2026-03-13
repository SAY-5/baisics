import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getStreakGap, recalculateStreak, getStreak } from '@/lib/streaks';

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [streak, gap] = await Promise.all([
      getStreak(session.user.id),
      getStreakGap(session.user.id),
    ]);

    return NextResponse.json({ streak, gap });
  } catch (error) {
    console.error('Error fetching streak:', error);
    return NextResponse.json({ error: 'Failed to fetch streak' }, { status: 500 });
  }
}

export async function POST() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const result = await recalculateStreak(session.user.id);
    const gap = await getStreakGap(session.user.id);

    return NextResponse.json({ streak: result, gap });
  } catch (error) {
    console.error('Error recalculating streak:', error);
    return NextResponse.json({ error: 'Failed to recalculate streak' }, { status: 500 });
  }
}
