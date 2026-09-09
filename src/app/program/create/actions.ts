'use server';

import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { expandExerciseSynonyms } from '@/lib/exercise-synonyms';
import { getProgramPhases, ProgramSchema, type ProgramFormData } from '@/lib/program-form';

export type { ProgramFormData, WorkoutFormData, ExerciseFormData } from '@/lib/program-form';

export async function createManualProgram(data: ProgramFormData) {
  const session = await auth();

  if (!session?.user?.id) {
    throw new Error('Authentication required');
  }

  const userId = session.user.id;

  // Validate input
  const parsed = ProgramSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.flatten() };
  }

  const { name, description, goal, daysPerWeek } = parsed.data;
  const phases = getProgramPhases(parsed.data);

  let programId: string | null = null;

  try {
    // Create program with nested workoutPlan, workouts, and exercises in transaction
    const program = await prisma.$transaction(async (tx) => {
      // Create Program
      const prog = await tx.program.create({
        data: {
          name,
          description: description || null,
          source: 'manual',
          createdBy: userId,
          daysPerWeek,
          durationWeeks: parsed.data.phases?.reduce((total, phase) => total + phase.durationWeeks, 0),
        },
      });

      // Keep each phase's workouts and metadata together in the transaction.
      for (const [phaseIndex, phase] of phases.entries()) {
        const workoutPlan = await tx.workoutPlan.create({
          data: {
            userId,
            programId: prog.id,
            phase: phaseIndex + 1,
            phaseName: phase.name,
            phaseDurationWeeks: phase.durationWeeks,
            daysPerWeek,
            splitType: goal || 'custom',
            phaseExplanation: 'Manually created program',
            dailyCalories: 0,
            proteinGrams: 0,
            carbGrams: 0,
            fatGrams: 0,
          },
        });

        // Create Workouts and Exercises
        for (const workout of phase.workouts) {
          const createdWorkout = await tx.workout.create({
            data: {
              name: workout.name,
              focus: workout.focus,
              dayNumber: workout.dayNumber,
              workoutPlanId: workoutPlan.id,
            },
          });

          // Create exercises for this workout
          for (const exercise of workout.exercises) {
            await tx.exercise.create({
              data: {
                name: exercise.name,
                sets: exercise.sets,
                measureType: exercise.measureType,
                measureValue: exercise.measureValue,
                restPeriod: exercise.restPeriod ?? 60,
                sortOrder: exercise.sortOrder,
                workoutId: createdWorkout.id,
                exerciseLibraryId: exercise.exerciseLibraryId,
              },
            });
          }
        }
      }

      return prog;
    });

    programId = program.id;
  } catch (error) {
    console.error('Failed to create program:', error);

    // Handle Prisma-specific errors with more helpful messages
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      switch (error.code) {
        case 'P2002':
          return { error: { formErrors: ['A program with this name already exists.'], fieldErrors: {} } };
        case 'P2003':
          return { error: { formErrors: ['Invalid exercise reference. Please refresh and try again.'], fieldErrors: {} } };
        case 'P2025':
          return { error: { formErrors: ['Referenced data not found. Please refresh and try again.'], fieldErrors: {} } };
        default:
          return { error: { formErrors: ['Database error. Please try again.'], fieldErrors: {} } };
      }
    }

    // Handle validation errors from Prisma
    if (error instanceof Prisma.PrismaClientValidationError) {
      return { error: { formErrors: ['Invalid data format. Please check your inputs.'], fieldErrors: {} } };
    }

    // Generic fallback for unknown errors
    return { error: { formErrors: ['Failed to create program. Please try again.'], fieldErrors: {} } };
  }

  // Redirect outside try/catch - redirect() throws NEXT_REDIRECT internally
  revalidatePath('/dashboard');
  redirect(`/program/${programId}`);
}

export interface ExerciseFilters {
  category?: string;
  equipment?: string;
  muscle?: string;
}

export async function searchExercises(query: string, filters?: ExerciseFilters, limit = 20) {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error('Authentication required');
  }

  // Allow empty query if filters are set
  const hasFilters = filters && (filters.category || filters.equipment || filters.muscle);
  if ((!query || query.length < 2) && !hasFilters) {
    return [];
  }

  // Sanitize, expand synonyms, and limit query length
  const sanitizedQuery = expandExerciseSynonyms(query?.trim() || '').slice(0, 100);

  // Build where clause
  const where: Record<string, unknown> = {};

  if (sanitizedQuery) {
    where.name = { contains: sanitizedQuery, mode: 'insensitive' };
  }

  if (filters?.category) {
    where.category = { equals: filters.category, mode: 'insensitive' };
  }

  if (filters?.equipment) {
    where.equipment = { has: filters.equipment };
  }

  if (filters?.muscle) {
    where.targetMuscles = { has: filters.muscle };
  }

  try {
    const exercises = await prisma.exerciseLibrary.findMany({
      where,
      select: {
        id: true,
        name: true,
        category: true,
        equipment: true,
        targetMuscles: true,
      },
      take: limit,
      orderBy: { name: 'asc' },
    });

    return exercises;
  } catch (error) {
    console.error('Exercise search failed:', {
      query: sanitizedQuery,
      error: error instanceof Error ? error.message : error,
    });
    throw new Error('Unable to search exercises. Please try again.');
  }
}

export async function getExerciseFilterOptions() {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error('Authentication required');
  }

  try {
    // Get distinct categories
    const categoriesRaw = await prisma.exerciseLibrary.findMany({
      select: { category: true },
      distinct: ['category'],
      orderBy: { category: 'asc' },
    });
    const categories = categoriesRaw
      .map(c => c.category)
      .filter((c): c is string => c !== null && c !== '');

    // Get all equipment (flatten arrays and dedupe)
    const equipmentRaw = await prisma.exerciseLibrary.findMany({
      select: { equipment: true },
      where: { equipment: { isEmpty: false } },
    });
    const equipment = [...new Set(equipmentRaw.flatMap(e => e.equipment))].sort();

    // Get all target muscles (flatten arrays and dedupe)
    const musclesRaw = await prisma.exerciseLibrary.findMany({
      select: { targetMuscles: true },
      where: { targetMuscles: { isEmpty: false } },
    });
    const muscles = [...new Set(musclesRaw.flatMap(m => m.targetMuscles))].sort();

    return { categories, equipment, muscles };
  } catch (error) {
    console.error('Failed to get filter options:', error);
    return { categories: [], equipment: [], muscles: [], error: 'Unable to load filter options' };
  }
}
