import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  cookies: { get: vi.fn(), set: vi.fn() },
  user: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
  program: { findFirst: vi.fn() },
  intake: { findFirst: vi.fn() },
}));
vi.mock('@/lib/auth', () => ({ auth: mocks.auth }));
vi.mock('next/headers', () => ({ cookies: async () => mocks.cookies }));
vi.mock('@/lib/prisma', () => ({ prisma: {
  user: mocks.user, program: mocks.program, userIntake: mocks.intake,
} }));

import { getUser, updateUser, getUserProgram, getSessionIntake } from '@/lib/actions/user';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue(null);
  mocks.user.findUnique.mockResolvedValue({ id: 'victim', email: 'victim@example.invalid' });
  mocks.user.update.mockResolvedValue({ id: 'victim', email: 'attacker@example.invalid' });
});

it('denies unauthenticated account reads without querying the user', async () => {
  expect(await getUser('victim')).toMatchObject({ success: false });
  expect(mocks.user.findUnique).not.toHaveBeenCalled();
});

it('denies arbitrary account email replacement without a session or guest proof', async () => {
  expect(await updateUser('victim', { email: 'attacker@example.invalid' })).toMatchObject({ success: false });
  expect(mocks.user.update).not.toHaveBeenCalled();
  expect(mocks.user.updateMany).not.toHaveBeenCalled();
});

it('denies cross-account program and intake reads', async () => {
  mocks.auth.mockResolvedValue({ user: { id: 'attacker' } });
  expect(await getUserProgram('victim', 'private-program')).toMatchObject({ success: false });
  expect(await getSessionIntake('victim')).toMatchObject({ success: false });
  expect(mocks.program.findFirst).not.toHaveBeenCalled();
  expect(mocks.intake.findFirst).not.toHaveBeenCalled();
});

it('does not permit account email changes without verification even for the owner', async () => {
  mocks.auth.mockResolvedValue({ user: { id: 'victim' } });
  expect(await updateUser('victim', { email: 'unverified@example.invalid' })).toMatchObject({ success: false });
  expect(mocks.user.update).not.toHaveBeenCalled();
  expect(mocks.user.updateMany).not.toHaveBeenCalled();
});
