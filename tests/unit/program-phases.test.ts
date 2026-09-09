import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  redirect: vi.fn(),
  transaction: vi.fn(),
  user: { findUnique: vi.fn() },
  coachClient: { findFirst: vi.fn() },
  tx: {
    program: { create: vi.fn() },
    workoutPlan: { create: vi.fn() },
    workout: { create: vi.fn() },
    exercise: { create: vi.fn() },
  },
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({
  prisma: { $transaction: mocks.transaction, user: mocks.user, coachClient: mocks.coachClient },
}));
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@prisma/client', () => ({
  Prisma: {
    PrismaClientKnownRequestError: class extends Error {},
    PrismaClientValidationError: class extends Error {},
  },
}));

import { createManualProgram } from '@/app/program/create/actions';
import { createCoachProgram } from '@/app/coach/programs/create/actions';

const workout = (name: string, restPeriod = 60) => ({
  name,
  focus: 'Strength',
  dayNumber: 1,
  exercises: [{
    exerciseLibraryId: '11111111-1111-4111-8111-111111111111',
    name: `${name} exercise`,
    sets: 3,
    measureType: 'REPS' as const,
    measureValue: 10,
    restPeriod,
    sortOrder: 0,
  }],
});

const input = () => ({
  name: 'Periodized program',
  daysPerWeek: 3,
  workouts: [workout('First')],
  phases: [
    { name: 'Build', durationWeeks: 4, workouts: [workout('First')] },
    { name: 'Recovery', durationWeeks: 1, workouts: [workout('Second', 0)] },
  ],
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ user: { id: 'owner-1' } });
  mocks.user.findUnique.mockResolvedValue({ isCoach: true });
  mocks.transaction.mockImplementation(callback => callback(mocks.tx));
  mocks.tx.program.create.mockResolvedValue({ id: 'program-1' });
  mocks.tx.workoutPlan.create.mockImplementation(async ({ data }) => ({ id: `plan-${data.phase}` }));
  mocks.tx.workout.create.mockImplementation(async ({ data }) => ({ id: `workout-${data.name}` }));
});

describe.each([
  ['manual', createManualProgram],
  ['coach', createCoachProgram],
] as const)('%s program phase persistence', (_kind, save) => {
  it('persists every named phase, duration, workout and exercise under its own plan', async () => {
    await save(input());

    expect(mocks.tx.workoutPlan.create.mock.calls.map(([call]) => ({
      phase: call.data.phase,
      name: call.data.phaseName,
      weeks: call.data.phaseDurationWeeks,
      userId: call.data.userId,
      programId: call.data.programId,
    }))).toEqual([
      { phase: 1, name: 'Build', weeks: 4, userId: 'owner-1', programId: 'program-1' },
      { phase: 2, name: 'Recovery', weeks: 1, userId: 'owner-1', programId: 'program-1' },
    ]);
    expect(mocks.tx.program.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ durationWeeks: 5, daysPerWeek: 3 }),
    }));
    expect(mocks.tx.workout.create.mock.calls.map(([call]) => [call.data.name, call.data.workoutPlanId]))
      .toEqual([['First', 'plan-1'], ['Second', 'plan-2']]);
    expect(mocks.tx.exercise.create.mock.calls.map(([call]) => [call.data.workoutId, call.data.restPeriod]))
      .toEqual([['workout-First', 60], ['workout-Second', 0]]);
    expect(mocks.transaction).toHaveBeenCalledOnce();
  });

  it('keeps accepting legacy single-phase callers', async () => {
    const { phases: _phases, ...legacy } = input();
    await save(legacy);
    expect(mocks.tx.workoutPlan.create).toHaveBeenCalledOnce();
    expect(mocks.tx.workout.create).toHaveBeenCalledOnce();
    expect(mocks.tx.exercise.create).toHaveBeenCalledOnce();
  });

  it.each([
    { name: 'Empty workouts', durationWeeks: 4, workouts: [] },
    { name: 'Invalid duration', durationWeeks: 0, workouts: [workout('Second')] },
    { name: 'Invalid duration', durationWeeks: 13, workouts: [workout('Second')] },
    { name: '', durationWeeks: 4, workouts: [workout('Second')] },
  ])('rejects invalid later phases before any write: $name', async (phase) => {
    const data = input();
    data.phases[1] = phase;
    let result: unknown;
    try {
      result = await save(data);
    } catch (error) {
      result = error;
    }
    expect(result).toBeDefined();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it('requires authentication before any write', async () => {
    mocks.auth.mockResolvedValue(null);
    await expect(save(input())).rejects.toThrow('Authentication required');
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});

it('requires coach status before saving a coach program', async () => {
  mocks.user.findUnique.mockResolvedValue({ isCoach: false });
  await expect(createCoachProgram(input())).rejects.toThrow('Coach access required');
  expect(mocks.transaction).not.toHaveBeenCalled();
});

it('rejects assignment to a client outside the authenticated coach relationship', async () => {
  mocks.coachClient.findFirst.mockResolvedValue(null);
  await expect(createCoachProgram({
    ...input(), clientId: '22222222-2222-4222-8222-222222222222',
  })).rejects.toThrow('Client not found');
  expect(mocks.transaction).not.toHaveBeenCalled();
});
