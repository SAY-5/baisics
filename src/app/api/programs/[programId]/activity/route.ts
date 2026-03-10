import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/auth';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ programId: string }> }
) {
  await params; // programId not used — query is user-scoped across all programs

  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;

    // Get 12 weeks of data across ALL programs for this user
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - (12 * 7));

    const [workoutLogs, checkIns] = await Promise.all([
      prisma.workoutLog.findMany({
        where: {
          userId,
          completedAt: { gte: startDate },
        },
        select: { id: true, completedAt: true },
      }),
      prisma.checkIn.findMany({
        where: {
          userId,
          date: { gte: startDate },
        },
        select: { id: true, date: true },
      }),
    ]);

    // De-duplicate workouts: only one entry per day
    const seenWorkoutDays = new Set<string>();
    const dedupedWorkoutLogs = workoutLogs.filter(log => {
      if (!log.completedAt) return false;
      const dayKey = log.completedAt.toISOString().split('T')[0];
      if (seenWorkoutDays.has(dayKey)) return false;
      seenWorkoutDays.add(dayKey);
      return true;
    });

    // De-duplicate check-ins: only one entry per day
    const seenCheckInDays = new Set<string>();
    const dedupedCheckIns = checkIns.filter(checkIn => {
      const dayKey = checkIn.date.toISOString().split('T')[0];
      if (seenCheckInDays.has(dayKey)) return false;
      seenCheckInDays.add(dayKey);
      return true;
    });

    // Combine all activities
    const activities = [
      ...dedupedWorkoutLogs.map(log => ({
        date: log.completedAt ? log.completedAt.toISOString() : '',
        type: 'workout' as const,
      })),
      ...dedupedCheckIns.map(checkIn => ({
        date: checkIn.date.toISOString(),
        type: 'check-in' as const,
      })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return NextResponse.json(activities);
  } catch (error) {
    console.error('Error fetching activity:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
