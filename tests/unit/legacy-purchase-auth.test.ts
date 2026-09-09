import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findUser: vi.fn(),
  createPurchase: vi.fn(),
  findPurchase: vi.fn(),
  updatePurchase: vi.fn(),
  updateUser: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({ prisma: {
  user: { findUnique: mocks.findUser, update: mocks.updateUser },
  purchaseSession: {
    create: mocks.createPurchase, findUnique: mocks.findPurchase, update: mocks.updatePurchase,
  },
  $transaction: mocks.transaction,
} }));
vi.mock('@auth/prisma-adapter', () => ({ PrismaAdapter: vi.fn(() => ({})) }));
vi.mock('@/lib/email', () => ({
  sendEmail: vi.fn(), emailConfig: { host: 'mail.invalid', port: 465, secure: true, from: 'test@example.invalid' },
}));
vi.mock('@/lib/analytics', () => ({ trackEvent: vi.fn() }));

import { authOptions } from '@/lib/auth';
import { POST as createPurchase } from '@/app/api/purchase-sessions/route';
import { POST as completePurchase } from '@/app/api/purchase-sessions/complete/route';

beforeEach(() => {
  vi.clearAllMocks();
  const user = { id: 'known-user', email: 'known@example.invalid', name: 'Synthetic user', image: null };
  mocks.findUser.mockResolvedValue(user);
  mocks.createPurchase.mockResolvedValue({ id: 'synthetic-purchase' });
  mocks.findPurchase.mockResolvedValue({
    id: 'synthetic-purchase', userId: user.id, user, status: 'pending',
    expiresAt: new Date(Date.now() + 60_000),
  });
  mocks.transaction.mockResolvedValue([]);
});

it('never authenticates using a known user ID and email as credentials', async () => {
  for (const provider of authOptions.providers) {
    if (provider.type !== 'credentials') continue;
    const configured = { ...provider, ...provider.options };
    const identity = await configured.authorize(
      { userId: 'known-user', email: 'known@example.invalid' },
      { body: {}, query: {}, headers: {}, method: 'POST' },
    );
    expect(identity).toBeNull();
  }
  expect(authOptions.providers.some(provider => provider.type === 'email')).toBe(true);
});

it('does not create an unsigned purchase proof for a caller-supplied user ID', async () => {
  const result = await createPurchase(new Request('http://localhost/api/purchase-sessions', {
    method: 'POST', body: JSON.stringify({ userId: 'known-user' }),
  }));
  expect(result.status).toBe(410);
  expect(mocks.createPurchase).not.toHaveBeenCalled();
});

it('does not grant premium or disclose identity from an unverified purchase session', async () => {
  const result = await completePurchase(new Request('http://localhost/api/purchase-sessions/complete', {
    method: 'POST', body: JSON.stringify({ sessionId: 'synthetic-purchase' }),
  }));
  expect(result.status).toBe(410);
  expect(mocks.findPurchase).not.toHaveBeenCalled();
  expect(mocks.updateUser).not.toHaveBeenCalled();
  expect(mocks.transaction).not.toHaveBeenCalled();
  expect(await result.json()).not.toHaveProperty('userId');
});
