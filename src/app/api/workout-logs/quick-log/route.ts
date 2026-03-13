import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/auth';
import { updateStreak } from '@/lib/streaks';
import { checkAndAwardMilestone } from '@/lib/milestone-service';
import { trackEvent } from '@/lib/analytics';

/**
 * Quick Log API - "I Did It" button
 * Creates a completed workout log without exercise details
 * User has 48 hours to backfill the details
 */
export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
    }
    const userId = session.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'User ID not found' }, { status: 401 });
    }

    const body = await request.json();
    const { workoutId, date } = body;

    if (!workoutId) {
      return NextResponse.json({ error: 'workoutId is required' }, { status: 400 });
    }

    // Parse optional date for retroactive logging
    let targetDate = new Date();
    if (date) {
      const parsed = new Date(date);
      if (isNaN(parsed.getTime())) {
        return NextResponse.json({ error: 'Invalid date format' }, { status: 400 });
      }
      if (parsed > new Date()) {
        return NextResponse.json({ error: 'Cannot log workouts in the future' }, { status: 400 });
      }
      targetDate = parsed;
    }

    // Get the workout to verify it exists and get its program
    const workout = await prisma.workout.findUnique({
      where: { id: workoutId },
      include: {
        workoutPlan: {
          include: {
            program: true
          }
        }
      }
    });

    if (!workout || !workout.workoutPlan?.program) {
      return NextResponse.json({ error: 'Workout or program not found' }, { status: 404 });
    }

    const now = new Date();
    const expiryDate = new Date(now.getTime() + 48 * 60 * 60 * 1000); // 48 hours from now

    // Check for existing completed log for this workout on the target date
    const startOfDay = new Date(targetDate);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setUTCHours(23, 59, 59, 999);

    const existingLog = await prisma.workoutLog.findFirst({
      where: {
        userId,
        workoutId,
        status: 'completed',
        completedAt: {
          gte: startOfDay,
          lte: endOfDay,
        },
      },
      include: {
        workout: true,
      },
    });

    // If already logged on that date, return existing log instead of creating duplicate
    if (existingLog) {
      return NextResponse.json({
        success: true,
        alreadyLogged: true,
        workoutLog: {
          id: existingLog.id,
          workoutId: existingLog.workoutId,
          workoutName: existingLog.workout.name,
          completedAt: existingLog.completedAt,
          quickLog: existingLog.quickLog,
          quickLogExpiry: existingLog.quickLogExpiry,
        },
        message: 'This workout was already logged on that date.',
      });
    }

    // Create a completed workout log with quickLog flag
    const workoutLog = await prisma.workoutLog.create({
      data: {
        userId,
        workoutId,
        programId: workout.workoutPlan.program.id,
        status: 'completed',
        startedAt: targetDate,
        completedAt: targetDate,
        quickLog: true,
        quickLogExpiry: expiryDate,
        notes: 'Quick logged - details can be added within 48 hours',
      },
      include: {
        workout: true
      }
    });

    // Update workout streak (non-blocking)
    let streakData = { current: 0, longest: 0, extended: false };
    try {
      streakData = await updateStreak(userId, targetDate);
    } catch (streakError) {
      console.error('Failed to update streak (workout still logged):', {
        userId,
        workoutLogId: workoutLog.id,
        error: streakError instanceof Error ? streakError.message : String(streakError)
      });
    }

    // Check for milestone achievements (non-blocking)
    let milestoneData = { unlocked: false, milestone: null as string | null, totalWorkouts: 0, totalVolume: 0 };
    try {
      milestoneData = await checkAndAwardMilestone(userId);
    } catch (milestoneError) {
      console.error('Failed to check milestones (workout still logged):', {
        userId,
        workoutLogId: workoutLog.id,
        error: milestoneError instanceof Error ? milestoneError.message : String(milestoneError)
      });
    }

    return NextResponse.json({
      success: true,
      workoutLog: {
        id: workoutLog.id,
        workoutId: workoutLog.workoutId,
        workoutName: workoutLog.workout.name,
        completedAt: workoutLog.completedAt,
        quickLog: workoutLog.quickLog,
        quickLogExpiry: workoutLog.quickLogExpiry,
      },
      streak: {
        current: streakData.current,
        longest: streakData.longest,
        extended: streakData.extended
      },
      milestone: milestoneData.unlocked ? {
        unlocked: true,
        type: milestoneData.milestone,
        totalWorkouts: milestoneData.totalWorkouts,
        totalVolume: milestoneData.totalVolume,
      } : null,
      message: 'Workout logged! You can add details within 48 hours.',
    });
  } catch (error) {
    console.error('Error creating quick log:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

/**
 * Skip Workout API
 * PUT /api/workout-logs/quick-log
 * Creates a WorkoutLog with status='skipped' — intentional, not a miss.
 * Does NOT update streak (skipping is a deliberate choice, not a lapse).
 * Does NOT advance the program counter.
 */
export async function PUT(request: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
    }
    const userId = session.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'User ID not found' }, { status: 401 });
    }

    const body = await request.json();
    const { workoutId, reason } = body;

    if (!workoutId) {
      return NextResponse.json({ error: 'workoutId is required' }, { status: 400 });
    }

    // Get the workout to verify it exists and get its program
    const workout = await prisma.workout.findUnique({
      where: { id: workoutId },
      include: {
        workoutPlan: {
          include: {
            program: true,
          },
        },
      },
    });

    if (!workout || !workout.workoutPlan?.program) {
      return NextResponse.json({ error: 'Workout or program not found' }, { status: 404 });
    }

    // Ownership check — prevent skipping workouts from other users' programs
    if (workout.workoutPlan.program.createdBy !== userId) {
      return NextResponse.json({ error: 'Workout or program not found' }, { status: 404 });
    }

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const endOfDay = new Date(now);
    endOfDay.setUTCHours(23, 59, 59, 999);

    // Block skipping an already-completed workout
    const existingCompleted = await prisma.workoutLog.findFirst({
      where: { userId, workoutId, status: 'completed', completedAt: { gte: startOfDay, lte: endOfDay } },
    });
    if (existingCompleted) {
      return NextResponse.json({ error: 'Workout already completed today' }, { status: 409 });
    }

    // Check if already skipped today (prevent duplicates)
    const existingSkip = await prisma.workoutLog.findFirst({
      where: {
        userId,
        workoutId,
        status: 'skipped',
        startedAt: {
          gte: startOfDay,
          lte: endOfDay,
        },
      },
      include: { workout: true },
    });

    if (existingSkip) {
      return NextResponse.json({
        success: true,
        alreadySkipped: true,
        workoutLog: {
          id: existingSkip.id,
          workoutId: existingSkip.workoutId,
          workoutName: existingSkip.workout.name,
          status: existingSkip.status,
        },
        message: 'Already skipped today.',
      });
    }

    const notes = reason ? `Skipped: ${reason}` : 'Skipped by user';

    // Create a skipped workout log
    const workoutLog = await prisma.workoutLog.create({
      data: {
        userId,
        workoutId,
        programId: workout.workoutPlan.program.id,
        status: 'skipped',
        startedAt: now,
        completedAt: null,
        notes,
      },
      include: { workout: true },
    });

    // Track the skip event (non-blocking)
    trackEvent({
      category: 'workout',
      event: 'workout_skipped',
      userId,
      metadata: {
        workoutLogId: workoutLog.id,
        workoutId,
        programId: workout.workoutPlan.program.id,
        reason: reason || null,
      },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      workoutLog: {
        id: workoutLog.id,
        workoutId: workoutLog.workoutId,
        workoutName: workoutLog.workout.name,
        status: workoutLog.status,
        skippedAt: workoutLog.startedAt,
      },
      message: "Workout skipped. Rest up \u2014 your program will be here when you're back.",
    });
  } catch (error) {
    console.error('Error skipping workout:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
