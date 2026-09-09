import { expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ auth: vi.fn(), redirect: vi.fn() }));
vi.mock('@/lib/auth', () => ({ auth: mocks.auth }));
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }));

import PurchaseSuccessPage from '@/app/purchase/success/page';

it('requires verified sign-in when an anonymous user follows an old purchase return URL', async () => {
  mocks.redirect.mockClear();
  mocks.auth.mockResolvedValue(null);
  await PurchaseSuccessPage();
  expect(mocks.redirect).toHaveBeenCalledExactlyOnceWith('/auth/signin');
});

it('shows the existing account state for an authenticated user', async () => {
  mocks.redirect.mockClear();
  mocks.auth.mockResolvedValue({ user: { id: 'verified-user' } });
  await PurchaseSuccessPage();
  expect(mocks.redirect).toHaveBeenCalledExactlyOnceWith('/dashboard');
});
