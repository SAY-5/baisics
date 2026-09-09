import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), cookies: { get: vi.fn(), set: vi.fn() },
  user: {
    findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), updateMany: vi.fn(), create: vi.fn(),
  },
  program: { findFirst: vi.fn() }, intake: { findFirst: vi.fn() },
}));
vi.mock('@/lib/auth', () => ({ auth: mocks.auth }));
vi.mock('next/headers', () => ({ cookies: async () => mocks.cookies }));
vi.mock('@/lib/prisma', () => ({ prisma: {
  user: mocks.user, program: mocks.program, userIntake: mocks.intake,
} }));

// Keep the real ownership resolver and JWT encoding/decoding. Only the incoming
// session, cookie store, and database are replaced with synthetic boundaries.
import {
  getUser, updateUser, createAnonUser, getUserProgram, getSessionIntake,
} from '@/lib/actions/user';

const userId = '11111111-1111-4111-8111-111111111111';
const otherId = '22222222-2222-4222-8222-222222222222';
const guest = { id: userId, email: null, emailVerified: null, accounts: [] };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('NEXTAUTH_SECRET', 'synthetic-user-action-secret-with-at-least-32-characters');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.auth.mockResolvedValue({ user: { id: userId } });
  mocks.user.findUnique.mockResolvedValue(guest);
  mocks.user.create.mockResolvedValue(guest);
  mocks.user.updateMany.mockResolvedValue({ count: 1 });
  mocks.user.findUniqueOrThrow.mockResolvedValue({ ...guest, email: 'new@example.invalid' });
  const cookies = new Map<string, string>();
  mocks.cookies.set.mockImplementation((name: string, value: string) => cookies.set(name, value));
  mocks.cookies.get.mockImplementation((name: string) => {
    const value = cookies.get(name);
    return value ? { value } : undefined;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function startGuestRequest() {
  mocks.auth.mockResolvedValue(null);
  expect(await createAnonUser(userId)).toMatchObject({ success: true });
}

describe('getUser', () => {
  it('returns the authenticated owner', async () => {
    const user = { ...guest, email: 'owner@example.invalid', name: 'Synthetic owner' };
    mocks.user.findUnique.mockResolvedValue(user);
    await expect(getUser(userId)).resolves.toEqual({ success: true, user });
    expect(mocks.user.findUnique).toHaveBeenCalledWith({ where: { id: userId } });
  });

  it('returns null if the authenticated account no longer exists', async () => {
    mocks.user.findUnique.mockResolvedValue(null);
    await expect(getUser(userId)).resolves.toEqual({ success: true, user: null });
  });

  it('rejects an empty identity without querying the database', async () => {
    expect(await getUser('')).toMatchObject({ success: false, error: 'UNAUTHORIZED' });
    expect(mocks.user.findUnique).not.toHaveBeenCalled();
  });

  it('allows a newly created guest to read its own record using its issued cookie', async () => {
    await startGuestRequest();
    expect(await getUser(userId)).toMatchObject({ success: true, user: guest });
  });
});

describe('updateUser', () => {
  it('binds a normalized email once for the guest that holds the issued cookie', async () => {
    await startGuestRequest();
    const result = await updateUser(userId, { email: ' NEW@example.invalid ' });
    expect(result).toMatchObject({ success: true, user: { id: userId, email: 'new@example.invalid' } });
    expect(mocks.user.updateMany).toHaveBeenCalledWith({
      where: { id: userId, email: null, emailVerified: null, accounts: { none: {} } },
      data: { email: 'new@example.invalid' },
    });
  });

  it('lets the owner retry the same email without changing the account', async () => {
    mocks.user.findUnique.mockResolvedValue({ ...guest, email: 'new@example.invalid' });
    expect(await updateUser(userId, { email: 'new@example.invalid' })).toMatchObject({ success: true });
    expect(mocks.user.updateMany).not.toHaveBeenCalled();
  });

  it('maps an email uniqueness conflict to a retryable registration error', async () => {
    await startGuestRequest();
    mocks.user.updateMany.mockRejectedValue(new Prisma.PrismaClientKnownRequestError(
      'Synthetic email conflict', { code: 'P2002', clientVersion: 'synthetic' },
    ));
    expect(await updateUser(userId, { email: 'new@example.invalid' }))
      .toMatchObject({ success: false, error: 'EMAIL_EXISTS' });
  });

  it('returns an error rather than success if the conditional write fails', async () => {
    await startGuestRequest();
    mocks.user.updateMany.mockRejectedValue(new Error('Synthetic connection failure'));
    expect(await updateUser(userId, { email: 'new@example.invalid' }))
      .toMatchObject({ success: false, error: 'UNKNOWN_ERROR' });
  });

  it('rejects malformed email without a database write', async () => {
    expect(await updateUser(userId, { email: 'not-an-email' }))
      .toMatchObject({ success: false, error: 'INVALID_EMAIL' });
    expect(mocks.user.updateMany).not.toHaveBeenCalled();
  });
});

describe('createAnonUser', () => {
  it('creates a new UUID guest before issuing its ownership cookie', async () => {
    expect(await createAnonUser(userId)).toMatchObject({ success: true, user: guest });
    expect(mocks.user.create).toHaveBeenCalledWith({ data: { id: userId } });
    expect(mocks.cookies.set).toHaveBeenCalledOnce();
    expect(mocks.user.create.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.cookies.set.mock.invocationCallOrder[0]);
  });

  it('rejects an invalid guest ID before creating a row or cookie', async () => {
    expect(await createAnonUser('not-a-uuid')).toMatchObject({ success: false, error: 'Invalid guest ID' });
    expect(mocks.user.create).not.toHaveBeenCalled();
    expect(mocks.cookies.set).not.toHaveBeenCalled();
  });

  it.each(['Synthetic database failure', 'Synthetic duplicate ID'])('does not issue ownership proof after %s', async message => {
    mocks.user.create.mockRejectedValue(new Error(message));
    expect(await createAnonUser(userId)).toMatchObject({ success: false, error: 'Failed to create anonymous user' });
    expect(mocks.user.create).toHaveBeenCalled();
    expect(mocks.cookies.set).not.toHaveBeenCalled();
  });
});

const program = {
  id: 'program-1', name: 'Synthetic program', userImages: [],
  workoutPlans: [{
    id: 'plan-1', phase: 1, fatGrams: 80, proteinGrams: 150, carbGrams: 200,
    dailyCalories: 2100, workouts: [{ id: 'workout-1', dayNumber: 1, exercises: [] }],
  }],
  createdByUser: { id: userId },
};

describe('getUserProgram', () => {
  it('returns only a public coach profile for an assigned client\'s program', async () => {
    const coach = {
      id: otherId, name: 'Synthetic coach', image: null,
      password: 'synthetic-private-value', email: 'private@example.invalid', stripeCustomerId: 'synthetic-customer',
    };
    mocks.program.findFirst.mockImplementation(async ({ where, include }) => {
      expect(where.workoutPlans.some.userId).toBe(userId);
      return { ...program, createdByUser: include.createdByUser === true ? coach : Object.fromEntries(
        Object.entries(coach).filter(([key]) => include.createdByUser.select[key]),
      ) };
    });
    const result = await getUserProgram(userId, 'program-1');
    expect(result.success).toBe(true);
    expect(result.program?.createdByUser).toEqual({ id: otherId, name: 'Synthetic coach', image: null });
  });

  it('maps nutrition while restricting the program query to the authenticated owner', async () => {
    mocks.program.findFirst.mockResolvedValue(program);
    const result = await getUserProgram(userId, 'program-1');
    expect(result.success).toBe(true);
    expect(result.program?.workoutPlans[0].nutrition).toEqual({
      macros: { fats: 80, protein: 150, carbs: 200 }, dailyCalories: 2100,
    });
    expect(mocks.program.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'program-1', workoutPlans: { some: { userId } } },
    }));
  });

  it('preserves null nutrition fields in the real action response', async () => {
    mocks.program.findFirst.mockResolvedValue({ ...program, workoutPlans: [{
      ...program.workoutPlans[0], fatGrams: null, proteinGrams: null, carbGrams: null, dailyCalories: null,
    }] });
    const result = await getUserProgram(userId, 'program-1');
    expect(result.program?.workoutPlans[0].nutrition).toEqual({
      macros: { fats: null, protein: null, carbs: null }, dailyCalories: null,
    });
  });

  it('rejects an empty user ID before reading a program', async () => {
    expect(await getUserProgram('', 'program-1')).toMatchObject({ success: false, error: 'UNAUTHORIZED' });
    expect(mocks.program.findFirst).not.toHaveBeenCalled();
  });

  it('rejects a missing program ID before querying', async () => {
    expect(await getUserProgram(userId, '')).toMatchObject({ success: false, error: 'User ID is required' });
    expect(mocks.program.findFirst).not.toHaveBeenCalled();
  });

  it('reports a missing program', async () => {
    mocks.program.findFirst.mockResolvedValue(null);
    expect(await getUserProgram(userId, 'missing')).toMatchObject({ success: false, error: 'Program not found' });
  });

  it('handles a database read failure', async () => {
    mocks.program.findFirst.mockRejectedValue(new Error('Synthetic connection failure'));
    expect(await getUserProgram(userId, 'program-1')).toMatchObject({ success: false, error: 'Failed to fetch program' });
  });
});

describe('getSessionIntake', () => {
  it('reads the newest intake belonging to the authenticated owner', async () => {
    const intake = { id: 'intake-1', userId, trainingGoal: 'Synthetic strength' };
    mocks.intake.findFirst.mockResolvedValue(intake);
    expect(await getSessionIntake(userId)).toEqual({ success: true, intake });
    expect(mocks.intake.findFirst).toHaveBeenCalledWith({
      where: { userId }, orderBy: { createdAt: 'desc' },
    });
  });

  it('returns null when no intake exists', async () => {
    mocks.intake.findFirst.mockResolvedValue(null);
    expect(await getSessionIntake(userId)).toEqual({ success: true, intake: null });
  });

  it('rejects a missing identity without a database read', async () => {
    expect(await getSessionIntake('')).toMatchObject({ success: false, error: 'UNAUTHORIZED' });
    expect(mocks.intake.findFirst).not.toHaveBeenCalled();
  });

  it('handles a database read failure', async () => {
    mocks.intake.findFirst.mockRejectedValue(new Error('Synthetic connection failure'));
    expect(await getSessionIntake(userId)).toMatchObject({ success: false, error: 'Failed to fetch intake data' });
  });
});

it.each([null, { user: { id: otherId } }])('rejects account access with an absent or different session: %j', async session => {
  mocks.auth.mockResolvedValue(session);
  expect(await getUser(userId)).toMatchObject({ success: false, error: 'UNAUTHORIZED' });
  expect(await updateUser(userId, { email: 'new@example.invalid' })).toMatchObject({ success: false, error: 'UNAUTHORIZED' });
  expect(await getUserProgram(userId, 'program-1')).toMatchObject({ success: false, error: 'UNAUTHORIZED' });
  expect(await getSessionIntake(userId)).toMatchObject({ success: false, error: 'UNAUTHORIZED' });
  expect(mocks.user.findUnique).not.toHaveBeenCalled();
  expect(mocks.user.updateMany).not.toHaveBeenCalled();
  expect(mocks.program.findFirst).not.toHaveBeenCalled();
  expect(mocks.intake.findFirst).not.toHaveBeenCalled();
});
