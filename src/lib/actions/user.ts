'use server'

import { prisma } from '@/lib/prisma';
import { User } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prepareGuestSession, resolveAuthorizedUserId } from '@/lib/guest-auth';

/**
 * User-related server actions
 * Extracted from src/app/start/actions.ts during legacy cleanup (#168)
 */

export async function getUser(userId: string) {
  if (!(await resolveAuthorizedUserId(userId))) return { success: false, user: null, error: 'UNAUTHORIZED' };
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });
  return { success: true, user };
}

export async function updateUser(userId: string, data: { email?: string }): Promise<{ success: boolean; user?: User; error?: string }> {
  if (!(await resolveAuthorizedUserId(userId))) return { success: false, error: 'UNAUTHORIZED' };
  const parsed = z.object({ email: z.string().trim().toLowerCase().email().max(254) }).strict().safeParse(data);
  if (!parsed.success) return { success: false, error: 'INVALID_EMAIL' };
  try {
    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) return { success: false, error: 'UNAUTHORIZED' };
    if (existing.email === parsed.data.email) return { success: true, user: existing };
    // Bind an email once to a new guest. Replacing an account email requires
    // its own verification flow, never an arbitrary update by this action.
    if (existing.email || existing.emailVerified) return { success: false, error: 'EMAIL_CHANGE_REQUIRES_VERIFICATION' };
    const updated = await prisma.user.updateMany({
      where: { id: userId, email: null, emailVerified: null, accounts: { none: {} } },
      data: { email: parsed.data.email },
    });
    if (updated.count !== 1) return { success: false, error: 'EMAIL_CHANGE_REQUIRES_VERIFICATION' };
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return { success: true, user };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return { success: false, error: 'EMAIL_EXISTS' };
      }
    }
    console.error('Error updating user:', error);
    return { success: false, error: 'UNKNOWN_ERROR' };
  }
}

export async function createAnonUser(userId: string) {
  if (!z.string().uuid().safeParse(userId).success) return { success: false, error: 'Invalid guest ID' };
  try {
    const commitGuestSession = await prepareGuestSession(userId);
    const user = await prisma.user.create({
      data: {
        id: userId,
      },
    });
    commitGuestSession();
    return { success: true, user };
  } catch (error) {
    console.error('Failed to create anonymous user:', error);
    return { success: false, error: 'Failed to create anonymous user' };
  }
}

export async function getUserProgram(userId: string, programId: string) {
  if (!(await resolveAuthorizedUserId(userId))) return { success: false, error: 'UNAUTHORIZED' };
  if (!userId || !programId) {
    return { success: false, error: 'User ID is required' };
  }

  try {
    const program = await prisma.program.findFirst({
      where: {
        workoutPlans: {
          some: {
            userId,
          },
        },
        id: programId,
      },
      include: {
        userImages: true,
        workoutPlans: {
          orderBy: {
            phase: 'asc',
          },
          include: {
            workouts: {
              orderBy: {
                dayNumber: 'asc',
              },
              include: {
                exercises: { orderBy: { sortOrder: 'asc' } },
              }
            }
          }
        },
        createdByUser: { select: { id: true, name: true, image: true } },
      },
    });

    if (!program) {
      return { success: false, error: 'Program not found' };
    }

    // Transform DB schema to API response format
    const finalProgram = {
      ...program,
      workoutPlans: program.workoutPlans.map(plan => ({
        ...plan,
        nutrition: {
          macros: {
            fats: plan.fatGrams,
            protein: plan.proteinGrams,
            carbs: plan.carbGrams,
          },
          dailyCalories: plan.dailyCalories,
        }
      }))
    }
    return { success: true, program: finalProgram };
  } catch (error) {
    console.error('Failed to fetch program:', error);
    return { success: false, error: 'Failed to fetch program' };
  }
}

export async function getSessionIntake(userId: string) {
  if (!(await resolveAuthorizedUserId(userId))) return { success: false, error: 'UNAUTHORIZED' };
  if (!userId) {
    return { success: false, error: 'User ID is required' };
  }

  try {
    const intake = await prisma.userIntake.findFirst({
      where: {
        userId: userId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return { success: true, intake };
  } catch (error) {
    console.error('Failed to fetch intake:', error);
    return { success: false, error: 'Failed to fetch intake data' };
  }
}
