// @vitest-environment jsdom

import { act, createElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  updateUser: vi.fn(), signIn: vi.fn(), refresh: vi.fn(), email: vi.fn(),
  trackConversion: vi.fn(), trackDismiss: vi.fn(), variant: 'A',
}));

vi.mock('@/lib/actions/user', () => ({ updateUser: mocks.updateUser }));
vi.mock('next-auth/react', () => ({ signIn: mocks.signIn }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => createElement('a', { href }, children),
}));
vi.mock('@/utils/abTest', () => ({ useABTest: () => ({
  variant: mocks.variant, trackConversion: mocks.trackConversion, trackDismiss: mocks.trackDismiss,
}) }));
vi.mock('@next/third-parties/google', () => ({ sendGTMEvent: vi.fn() }));
vi.mock('@/app/hi/actions', () => ({ sendEmailAction: mocks.email }));
vi.mock('@/lib/email/templates', () => ({ welcomeFreeTemplate: vi.fn(), welcomePremiumTemplate: vi.fn() }));
vi.mock('@/lib/email/templates/admin', () => ({ adminSignupNotificationTemplate: vi.fn() }));

import { UpsellModal } from '@/app/components/UpsellModal';

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();
const onEmailSubmit = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  mocks.variant = 'A';
  mocks.updateUser.mockResolvedValue({ success: true });
  mocks.signIn.mockResolvedValue({ ok: true, error: null, status: 200, url: '/dashboard' });
  mocks.email.mockResolvedValue({ success: true });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function render(isOpen = true) {
  await act(async () => root.render(createElement(UpsellModal, {
    isOpen, onClose, onEmailSubmit, onPurchase: vi.fn(),
    userEmail: 'synthetic@example.invalid', userId: 'owner-1',
  })));
}

async function submit() {
  const form = container.querySelector('form');
  expect(form).not.toBeNull();
  await act(async () => form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
}

it.each(['A', 'B', 'C'])('variant %s requests email verification before showing confirmation', async variant => {
  mocks.variant = variant;
  await render();
  await submit();

  expect(mocks.updateUser).toHaveBeenCalledWith('owner-1', { email: 'synthetic@example.invalid' });
  expect(mocks.signIn).toHaveBeenCalledExactlyOnceWith('email', {
    email: 'synthetic@example.invalid', redirect: false, callbackUrl: '/dashboard',
  });
  expect(container.querySelector('h2')?.textContent?.trim()).toBe('Check your email');
  expect(container.textContent).toContain('Use the sign-in link to verify your email and open your dashboard.');
  expect(container.textContent).toContain('synthetic@example.invalid');
  expect(container.querySelector('form')).toBeNull();
  expect(mocks.email).not.toHaveBeenCalled();
  expect(onEmailSubmit).toHaveBeenCalledWith('synthetic@example.invalid');
  expect(onClose).not.toHaveBeenCalled();
});

it('keeps confirmation hidden until the email provider reports success', async () => {
  let resolveSignIn!: (value: { ok: boolean; error: null }) => void;
  mocks.signIn.mockReturnValue(new Promise(resolve => { resolveSignIn = resolve; }));
  await render();
  await submit();

  expect(container.querySelector('form')).not.toBeNull();
  expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
  expect(onEmailSubmit).not.toHaveBeenCalled();
  expect(container.textContent).not.toContain('Check your email');
  await act(async () => resolveSignIn({ ok: true, error: null }));
  expect(container.querySelector('h2')?.textContent?.trim()).toBe('Check your email');
});

it('keeps variant C retryable when sending the verification email fails', async () => {
  mocks.variant = 'C';
  mocks.signIn.mockResolvedValue({ ok: false, error: 'EmailSignin', status: 500 });
  await render();
  await submit();

  expect(container.querySelector('form')).not.toBeNull();
  expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
  expect(container.textContent).not.toContain("You're All Set!");
  expect(container.textContent).not.toContain('Check your email');
  expect(container.textContent).toMatch(/try again/i);
  expect(onEmailSubmit).not.toHaveBeenCalled();

  mocks.signIn.mockResolvedValue({ ok: true, error: null, status: 200 });
  await submit();
  expect(container.querySelector('h2')?.textContent?.trim()).toBe('Check your email');
});

it('keeps variant C errors visible when the email is already registered', async () => {
  mocks.variant = 'C';
  mocks.updateUser.mockResolvedValue({ success: false, error: 'EMAIL_EXISTS' });
  await render();
  await submit();
  expect(container.querySelector('form')).not.toBeNull();
  expect(container.textContent).toContain('already registered');
  expect(mocks.signIn).not.toHaveBeenCalled();
  expect(onEmailSubmit).not.toHaveBeenCalled();
});

it('resets confirmation when the modal is closed and reopened', async () => {
  await render();
  await submit();
  expect(container.querySelector('form')).toBeNull();
  await render(false);
  expect(container.textContent).toBe('');
  await render();
  expect(container.querySelector('form')).not.toBeNull();
  expect(container.textContent).not.toContain('Check your email');
});
