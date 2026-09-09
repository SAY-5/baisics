import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(), auth: vi.fn(), generate: vi.fn(), chat: vi.fn(), email: vi.fn(),
  prisma: {
    program: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    exercise: { findFirst: vi.fn(), update: vi.fn() },
    exerciseLibrary: { findUnique: vi.fn() },
    user: { findUnique: vi.fn(), update: vi.fn() },
    userIntake: { upsert: vi.fn() },
    workoutPlan: { create: vi.fn() },
    nutritionPlan: { findFirst: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
  },
}));

vi.mock('@/lib/guest-auth', () => ({ resolveAuthorizedUserId: mocks.authorize }));
vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.prisma }));
vi.mock('@/services/programGeneration', () => ({ convertIntakeToProfile: vi.fn() }));
vi.mock('@/services/programGeneration/leanGeneration', () => ({ generatePhaseLean: mocks.generate }));
vi.mock('@/utils/chat', () => ({ sendMessage: mocks.chat }));
vi.mock('@/lib/email', () => ({ sendEmail: mocks.email }));

import { POST as swapExercise } from '@/app/api/exercises/swap/route';
import { GET as getProgram, PATCH as patchProgram } from '@/app/api/programs/[programId]/route';
import { POST as generatePhase } from '@/app/api/programs/generate/phase/route';
import { processUserMessage, saveDemoIntake } from '@/app/hi/actions';
import * as intakeActions from '@/app/hi/actions';

const context = () => ({ params: Promise.resolve({ programId: 'program-1' }) });
const request = (body: unknown, method = 'POST') => new NextRequest('http://localhost/api/synthetic', {
  method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});
const profile = {
  sex: 'other', trainingGoal: 'Synthetic strength', weight: 150,
  experienceLevel: 'beginner', daysAvailable: 3, timePerSession: 60,
  environment: { primary: 'gym', limitations: [] },
  equipment: { type: 'full-gym', available: [] }, injuries: [], preferences: [],
};
const generationBody = () => ({
  userId: 'owner-1', programId: 'program-1', phaseNumber: 2, totalPhases: 2,
  previousPhases: [], profile,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.auth.mockResolvedValue(null);
  mocks.authorize.mockResolvedValue('owner-1');
  mocks.prisma.program.findFirst.mockResolvedValue({ id: 'program-1', createdBy: 'owner-1' });
  mocks.prisma.program.update.mockResolvedValue({ id: 'program-1', name: 'Renamed program' });
  mocks.prisma.exercise.findFirst.mockResolvedValue({ id: 'exercise-1' });
  mocks.prisma.exerciseLibrary.findUnique.mockResolvedValue({ id: 'library-1', name: 'Synthetic exercise' });
  mocks.prisma.exercise.update.mockResolvedValue({
    id: 'exercise-1', name: 'Synthetic exercise', sets: 3, reps: 8, restPeriod: 60,
    exerciseLibrary: { id: 'library-1' },
  });
  mocks.prisma.user.findUnique.mockResolvedValue({
    isPremium: false, trialStartedAt: null, trialEndsAt: null,
    programGenerationsThisMonth: 0, generationsResetAt: new Date(),
  });
  mocks.generate.mockResolvedValue({
    success: true,
    phase: {
      name: 'Synthetic phase', durationWeeks: 4, focus: 'Strength',
      explanation: 'Synthetic explanation', expectations: 'Synthetic expectations',
      keyPoints: [], splitType: 'full-body', workouts: [],
      nutrition: { dailyCalories: 2000, macros: { protein: 100, carbs: 250, fats: 65 } },
    },
    metadata: { inputTokens: 1, outputTokens: 1, model: 'synthetic', generationTimeMs: 1 },
  });
  mocks.chat.mockResolvedValue({
    success: true, data: { content: [{ text: JSON.stringify({ nextQuestion: 'Synthetic next question' }) }] },
  });
});

afterEach(() => vi.restoreAllMocks());

const routes = [
  ['exercise swap', () => swapExercise(request({
    userId: 'owner-1', exerciseId: 'exercise-1', newExerciseLibraryId: 'library-1',
  }))],
  ['program read', () => getProgram(new NextRequest('http://localhost/api/synthetic?userId=owner-1'), context())],
  ['program update', () => patchProgram(request({ userId: 'owner-1', name: 'Renamed program' }, 'PATCH'), context())],
  ['phase generation', () => generatePhase(request(generationBody()))],
] as const;

describe.each(routes)('%s authorization', (_name, invoke) => {
  it('rejects an untrusted requested identity before database or provider calls', async () => {
    // The shared resolver covers missing, forged, expired, and cross-user credentials.
    mocks.authorize.mockResolvedValue(null);
    const response = await invoke();
    expect(response.status).toBe(401);
    expect(mocks.authorize).toHaveBeenCalledWith('owner-1');
    for (const model of Object.values(mocks.prisma)) {
      for (const operation of Object.values(model)) expect(operation).not.toHaveBeenCalled();
    }
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it('allows an identity verified by the shared session/guest resolver', async () => {
    const response = await invoke();
    expect(response.status).toBe(200);
    expect(mocks.authorize).toHaveBeenCalledWith('owner-1');
  });
});

it('does not let a program query parameter replace a signed-in owner', async () => {
  mocks.auth.mockResolvedValue({ user: { id: 'different-user' } });
  mocks.authorize.mockResolvedValue(null);
  const response = await getProgram(new NextRequest('http://localhost/api/synthetic?userId=owner-1'), context());
  expect(response.status).toBe(401);
  expect(mocks.prisma.program.findFirst).not.toHaveBeenCalled();
});

it('lets the resolver select the session owner when no query identity is supplied', async () => {
  const response = await getProgram(new NextRequest('http://localhost/api/synthetic'), context());
  expect(response.status).toBe(200);
  expect(mocks.authorize).toHaveBeenCalledWith(null);
  expect(mocks.prisma.program.findFirst).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: 'program-1', createdBy: 'owner-1' },
  }));
});

it('returns only the program author\'s public profile fields', async () => {
  const author = {
    id: 'owner-1', name: 'Synthetic author', image: null,
    email: 'private@example.invalid', password: 'synthetic-private-value', stripeCustomerId: 'synthetic-customer',
  };
  // Simulate Prisma's selected relation fields, so the actual route response
  // exposes private fields if its relation query regresses to include: true.
  mocks.prisma.program.findFirst.mockImplementation(async ({ include }) => ({
    id: 'program-1', createdByUser: include.createdByUser === true ? author : Object.fromEntries(
      Object.entries(author).filter(([key]) => include.createdByUser.select[key]),
    ),
  }));
  const response = await getProgram(new NextRequest('http://localhost/api/synthetic'), context());
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.program.createdByUser).toEqual({ id: 'owner-1', name: 'Synthetic author', image: null });
});

it('retains exercise ownership checks after identifying the requester', async () => {
  mocks.prisma.exercise.findFirst.mockResolvedValue(null);
  const response = await swapExercise(request({
    userId: 'owner-1', exerciseId: 'exercise-1', newExerciseLibraryId: 'library-1',
  }));
  expect(response.status).toBe(404);
  expect(mocks.prisma.exercise.findFirst).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: 'exercise-1', workout: { workoutPlan: { program: { createdBy: 'owner-1' } } } },
  }));
  expect(mocks.prisma.exercise.update).not.toHaveBeenCalled();
});

it.each([1, 2])('rejects another user\'s existing program before phase %s generation or intake writes', async phaseNumber => {
  mocks.prisma.program.findFirst.mockResolvedValue(null);
  const response = await generatePhase(request({
    ...generationBody(), phaseNumber, intakeData: { trainingGoal: 'Synthetic replacement' },
  }));
  expect(response.status).toBe(404);
  expect(mocks.prisma.program.findFirst).toHaveBeenCalledWith({
    where: { id: 'program-1', createdBy: 'owner-1' }, select: { id: true },
  });
  expect(mocks.prisma.userIntake.upsert).not.toHaveBeenCalled();
  expect(mocks.prisma.user.update).not.toHaveBeenCalled();
  expect(mocks.generate).not.toHaveBeenCalled();
  expect(mocks.prisma.workoutPlan.create).not.toHaveBeenCalled();
  expect(mocks.prisma.nutritionPlan.updateMany).not.toHaveBeenCalled();
});

it('adds an authorized phase to the checked program and owner', async () => {
  const response = await generatePhase(request(generationBody()));
  expect(response.status).toBe(200);
  expect(mocks.prisma.program.findFirst.mock.invocationCallOrder[0])
    .toBeLessThan(mocks.generate.mock.invocationCallOrder[0]);
  expect(mocks.prisma.workoutPlan.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({
      program: { connect: { id: 'program-1' } }, user: { connect: { id: 'owner-1' } }, phase: 2,
    }),
  }));
});

it('creates a first program for the authorized owner', async () => {
  mocks.prisma.program.create.mockResolvedValue({ id: 'new-program' });
  const response = await generatePhase(request({ ...generationBody(), programId: undefined, phaseNumber: 1 }));
  expect(response.status).toBe(200);
  expect(mocks.prisma.program.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ createdBy: 'owner-1' }),
  }));
});

it('denies conversational provider access when the requested user is not authorized', async () => {
  mocks.authorize.mockResolvedValue(null);
  const result = await processUserMessage([{ role: 'user', content: 'Synthetic question' }], 'owner-1');
  expect(result.success).toBe(false);
  expect(mocks.authorize).toHaveBeenCalledWith('owner-1');
  expect(mocks.chat).not.toHaveBeenCalled();
});

it('processes a conversation for the authorized user', async () => {
  const result = await processUserMessage([{ role: 'user', content: 'Synthetic question' }], 'owner-1');
  expect(result.success).toBe(true);
  expect(result.message).toBe('Synthetic next question');
  expect(mocks.authorize).toHaveBeenCalledWith('owner-1');
  expect(mocks.chat).toHaveBeenCalledWith(expect.any(Array), 'owner-1');
});

it('denies demo intake writes when the requested user is not authorized', async () => {
  mocks.authorize.mockResolvedValue(null);
  await expect(saveDemoIntake('owner-1')).resolves.toEqual({ success: false });
  expect(mocks.authorize).toHaveBeenCalledWith('owner-1');
  expect(mocks.prisma.userIntake.upsert).not.toHaveBeenCalled();
});

it('saves demo intake for the authorized owner', async () => {
  await expect(saveDemoIntake('owner-1')).resolves.toEqual({ success: true });
  expect(mocks.authorize).toHaveBeenCalledWith('owner-1');
  expect(mocks.prisma.userIntake.upsert).toHaveBeenCalledWith(expect.objectContaining({
    where: { userId: 'owner-1' }, create: expect.objectContaining({ userId: 'owner-1' }),
  }));
});

it('does not expose a server action for arbitrary email delivery', () => {
  expect(intakeActions).not.toHaveProperty('sendEmailAction');
});
