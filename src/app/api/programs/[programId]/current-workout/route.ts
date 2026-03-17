import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/auth';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ programId: string }> }
) {
  const { programId } = await params;

  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const program = await prisma.program.findFirst({
      where: {
        id: programId,
        createdBy: session.user.id,
      },
      select: {
        id: true,
        currentPhase: true,
        workoutPlans: {
          orderBy: { phase: 'asc' },
          include: {
            workouts: {
              orderBy: { dayNumber: 'asc' },
              include: {
                exercises: { orderBy: { sortOrder: 'asc' } },
              },
            },
          },
        },
        workoutLogs: {
          where: { status: 'completed' },
          orderBy: { completedAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!program) {
      return NextResponse.json({ error: 'Program not found' }, { status: 404 });
    }

    // Find the workout plan for the current phase
    const currentPhase = program.currentPhase ?? 1;
    let currentPlan = program.workoutPlans.find(wp => wp.phase === currentPhase);

    // Fall back to first plan if current phase plan not found
    if (!currentPlan) {
      console.error(
        `Phase mismatch: program ${programId} has currentPhase=${currentPhase} but no matching plan. ` +
        `Available phases: [${program.workoutPlans.map(wp => wp.phase).join(', ')}]. Falling back to first plan.`
      );
      currentPlan = program.workoutPlans[0];
    }

    if (!currentPlan) {
      return NextResponse.json({ error: 'No workouts found in program' }, { status: 404 });
    }

    const workoutSequence = currentPlan.workouts;
    if (workoutSequence.length === 0) {
      return NextResponse.json({ error: 'No workouts found in program' }, { status: 404 });
    }

    // Get the most recently completed workout
    const lastWorkoutLog = program.workoutLogs[0];

    // Find the index of the last completed workout in our current phase sequence
    const lastWorkoutIndex = lastWorkoutLog
      ? workoutSequence.findIndex(w => w.id === lastWorkoutLog.workoutId)
      : -1;

    let nextWorkout;
    let advancedPhase = false;
    let resolvedPhase = currentPhase;

    if (lastWorkoutIndex === -1) {
      // No completed workout in current phase - start with first workout
      nextWorkout = workoutSequence[0];
    } else if (lastWorkoutIndex + 1 < workoutSequence.length) {
      // More workouts in current phase
      nextWorkout = workoutSequence[lastWorkoutIndex + 1];
    } else {
      // Completed last workout in current phase - check if we should advance
      // A phase is "complete" when all workouts have been completed at least once (one full rotation)
      // Note: phaseDurationWeeks is display-only for now. Progression is rotation-based, not time-based.
      const currentPhaseWorkoutIds = workoutSequence.map(w => w.id);
      const completedWorkoutsInPhase = await prisma.workoutLog.groupBy({
        by: ['workoutId'],
        where: {
          programId,
          status: 'completed',
          workoutId: { in: currentPhaseWorkoutIds },
        },
      });

      const allWorkoutsCompleted = currentPhaseWorkoutIds.every(
        id => completedWorkoutsInPhase.some(cw => cw.workoutId === id)
      );

      if (allWorkoutsCompleted) {
        const nextPhasePlan = program.workoutPlans.find(wp => wp.phase > currentPhase);

        if (nextPhasePlan && nextPhasePlan.workouts.length > 0) {
          try {
            await prisma.program.update({
              where: { id: programId },
              data: { currentPhase: nextPhasePlan.phase },
            });
            nextWorkout = nextPhasePlan.workouts[0];
            advancedPhase = true;
            resolvedPhase = nextPhasePlan.phase;
          } catch (updateErr) {
            console.error(
              `Failed to advance phase for program ${programId} from ${currentPhase} to ${nextPhasePlan.phase}:`,
              updateErr
            );
            // Degrade gracefully: loop in current phase rather than 500
            nextWorkout = workoutSequence[0];
          }
        } else {
          // No next phase - loop back to first workout of current phase
          nextWorkout = workoutSequence[0];
        }
      } else {
        // Not all workouts completed yet - loop back to first in this phase
        nextWorkout = workoutSequence[0];
      }
    }

    if (!nextWorkout) {
      console.error(`No next workout resolved for program ${programId}, phase ${currentPhase}`);
      return NextResponse.json({ error: 'Could not determine next workout' }, { status: 500 });
    }

    // Get most recent completion date for each workout across all phases
    const allWorkoutIds = program.workoutPlans.flatMap(wp => wp.workouts.map(w => w.id));
    const workoutCompletions = await prisma.workoutLog.groupBy({
      by: ['workoutId'],
      where: {
        programId,
        status: 'completed',
        workoutId: { in: allWorkoutIds },
      },
      _max: {
        completedAt: true,
      },
    });

    // Create a map of workoutId -> lastCompletedAt
    const completionMap = new Map(
      workoutCompletions.map(wc => [wc.workoutId, wc._max.completedAt])
    );

    // Build allWorkouts array with completion info (from current phase)
    const allWorkouts = workoutSequence.map(workout => ({
      id: workout.id,
      dayNumber: workout.dayNumber,
      name: workout.name,
      focus: workout.focus,
      exerciseCount: workout.exercises.length,
      lastCompletedAt: completionMap.get(workout.id) || null,
    }));

    return NextResponse.json({
      nextWorkout: {
        id: nextWorkout.id,
        name: nextWorkout.name,
        dayNumber: nextWorkout.dayNumber,
        focus: nextWorkout.focus,
        exerciseCount: nextWorkout.exercises.length,
      },
      totalWorkouts: workoutSequence.length,
      lastCompletedAt: lastWorkoutLog?.completedAt || null,
      currentPhase: resolvedPhase,
      advancedPhase,
      allWorkouts,
    });
  } catch (error) {
    console.error(`Error fetching current workout for program ${programId}:`, error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
