import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { encode, decode } from 'next-auth/jwt';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), cookies: { get: vi.fn(), set: vi.fn() },
  user: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
}));
vi.mock('@/lib/auth', () => ({ auth: mocks.auth }));
vi.mock('next/headers', () => ({ cookies: async () => mocks.cookies }));
vi.mock('@/lib/prisma', () => ({ prisma: { user: mocks.user } }));

import { resolveAuthorizedUserId } from '@/lib/guest-auth';
import { createAnonUser, updateUser } from '@/lib/actions/user';

const id = '34c29c76-5ad0-4465-9895-b452a6426db1';
const secret = 'synthetic-guest-secret-with-at-least-32-characters';
const guest = { id, email: null, emailVerified: null, accounts: [] };
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXTAUTH_SECRET', secret);
  mocks.auth.mockResolvedValue(null);
  mocks.user.create.mockResolvedValue(guest);
  mocks.user.findUnique.mockResolvedValue(guest);
  mocks.user.findUniqueOrThrow.mockResolvedValue({ ...guest, email: 'new@example.invalid' });
  mocks.user.updateMany.mockResolvedValue({ count: 1 });
});
afterEach(() => vi.unstubAllEnvs());

async function ownGuest() {
  expect(await createAnonUser(id)).toMatchObject({ success: true });
  const [name, token, options] = mocks.cookies.set.mock.calls[0];
  mocks.cookies.get.mockImplementation((key: string) => key === name ? { value: token } : undefined);
  return { name, token, options };
}

it('issues protected ownership proof only for a newly created guest', async () => {
  const { name, options } = await ownGuest();
  expect(name).toBe('__Host-baisics.guest-owner');
  expect(options).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 604800 });
  expect(await resolveAuthorizedUserId(id)).toBe(id);
  expect(await resolveAuthorizedUserId('another-user')).toBeNull();
});

it('does not mint ownership proof when the requested ID already exists', async () => {
  mocks.user.create.mockRejectedValue(new Error('Duplicate synthetic ID'));
  expect(await createAnonUser(id)).toMatchObject({ success: false });
  expect(mocks.cookies.set).not.toHaveBeenCalled();
});

it('does not create an unclaimable guest without a configured secret', async () => {
  vi.stubEnv('NEXTAUTH_SECRET', '');
  expect(await createAnonUser(id)).toMatchObject({ success: false });
  expect(mocks.user.create).not.toHaveBeenCalled();
  expect(mocks.cookies.set).not.toHaveBeenCalled();
});

it('supports the AUTH_SECRET alias with the same precedence as NextAuth', async () => {
  vi.stubEnv('NEXTAUTH_SECRET', undefined);
  vi.stubEnv('AUTH_SECRET', secret);
  await ownGuest();
  expect(await resolveAuthorizedUserId(id)).toBe(id);
});

it('rejects a modified guest token before querying any account', async () => {
  const { token } = await ownGuest();
  mocks.cookies.get.mockReturnValue({ value: token.slice(0, -8) + 'tampered' });
  mocks.user.findUnique.mockClear();
  expect(await resolveAuthorizedUserId(id)).toBeNull();
  expect(mocks.user.findUnique).not.toHaveBeenCalled();
});

it('does not accept guest proof as a real account session', async () => {
  const { token } = await ownGuest();
  await expect(decode({ token, secret })).rejects.toThrow();
});

it('rejects expired proof and ordinary account tokens in the guest cookie', async () => {
  for (const [salt, maxAge] of [['baisics.guest-owner.v1', -60], ['', 600]] as const) {
    const token = await encode({ token: { sub: id, guest: true }, secret, salt, maxAge });
    mocks.cookies.get.mockReturnValue({ value: token });
    expect(await resolveAuthorizedUserId(id)).toBeNull();
  }
  expect(mocks.user.findUnique).not.toHaveBeenCalled();
});

it('requires a real session once a guest has verified email or linked OAuth', async () => {
  await ownGuest();
  mocks.user.findUnique.mockResolvedValue({ ...guest, emailVerified: new Date() });
  expect(await resolveAuthorizedUserId(id)).toBeNull();
  mocks.user.findUnique.mockResolvedValue({ ...guest, accounts: [{ id: 'oauth' }] });
  expect(await resolveAuthorizedUserId(id)).toBeNull();
  mocks.auth.mockResolvedValue({ user: { id } });
  expect(await resolveAuthorizedUserId(id)).toBe(id);
  expect(await resolveAuthorizedUserId('another-user')).toBeNull();
});

it('binds a guest email once using a conditional write', async () => {
  await ownGuest();
  expect(await updateUser(id, { email: ' NEW@example.invalid ' })).toMatchObject({ success: true });
  expect(mocks.user.updateMany).toHaveBeenCalledWith({
    where: { id, email: null, emailVerified: null, accounts: { none: {} } },
    data: { email: 'new@example.invalid' },
  });
});

it('rejects overposted privileges without writing any account data', async () => {
  await ownGuest();
  expect(await updateUser(id, { email: 'new@example.invalid', isPremium: true } as never))
    .toMatchObject({ success: false, error: 'INVALID_EMAIL' });
  expect(mocks.user.updateMany).not.toHaveBeenCalled();
});

it('fails safely if email verification wins a concurrent binding attempt', async () => {
  await ownGuest();
  mocks.user.updateMany.mockResolvedValue({ count: 0 });
  expect(await updateUser(id, { email: 'new@example.invalid' })).toMatchObject({ success: false });
  expect(mocks.user.findUniqueOrThrow).not.toHaveBeenCalled();
});
