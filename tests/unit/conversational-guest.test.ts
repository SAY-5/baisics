// @vitest-environment jsdom

import { act, createElement, createRef, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ createUser: vi.fn(), processMessage: vi.fn() }));
vi.mock('@/lib/actions/user', () => ({ createAnonUser: mocks.createUser, getUser: vi.fn() }));
vi.mock('@/app/hi/actions', () => ({
  processUserMessage: mocks.processMessage, processModificationRequest: vi.fn(), saveDemoIntake: vi.fn(),
}));
vi.mock('@/app/components/ProgramDisplay', () => ({ ProgramDisplay: () => null }));
vi.mock('@/app/hi/components/GeneratingProgramTransition', () => ({ GeneratingProgramTransition: () => null }));
vi.mock('@/app/hi/components/DataReviewTransition', () => ({ DataReviewTransition: () => null }));
vi.mock('@/hooks/useStreamingGeneration', () => ({ useStreamingGeneration: () => ({
  generate: vi.fn(), isGenerating: false, phases: [], programMeta: null,
}) }));
vi.mock('@/components/ClaimWelcomeBanner', () => ({ clearWelcomeData: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => createElement('a', { href }, children),
}));
vi.mock('@next/third-parties/google', () => ({ sendGTMEvent: vi.fn() }));
vi.mock('framer-motion', () => ({
  motion: { div: ({ children, className }: { children: ReactNode; className?: string }) =>
    createElement('div', { className }, children) },
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
}));

import { ConversationalInterface } from '@/app/hi/components/ConversationalInterface';
import type { ConversationalIntakeRef } from '@/app/hi/components/ConversationalIntakeContainer';

const guestId = '11111111-1111-4111-8111-111111111111';
let container: HTMLDivElement;
let root: Root;
let chatRef = createRef<ConversationalIntakeRef>();

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.createUser.mockResolvedValue({ success: true, user: { id: guestId, email: null } });
  mocks.processMessage.mockResolvedValue({ success: true, message: 'Synthetic next question' });
  chatRef = createRef<ConversationalIntakeRef>();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render(preventNavigation: boolean, userId = '') {
  await act(async () => root.render(createElement(ConversationalInterface, {
    userId, user: null, preventNavigation, ref: chatRef,
  })));
  await act(async () => vi.advanceTimersByTime(1000));
}

async function submit(content: string) {
  const textarea = container.querySelector('textarea');
  expect(textarea).not.toBeNull();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, content);
    textarea!.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => container.querySelector('form')!.dispatchEvent(
    new Event('submit', { bubbles: true, cancelable: true }),
  ));
}

it.each([true, false])('uses the newly created guest for the first and subsequent messages (embedded=%s)', async embedded => {
  await render(embedded);
  await submit('Synthetic first question');

  expect(mocks.createUser).toHaveBeenCalledOnce();
  expect(mocks.processMessage).toHaveBeenCalledWith(expect.arrayContaining([
    { role: 'user', content: 'Synthetic first question' },
  ]), guestId, null);
  expect(mocks.createUser.mock.invocationCallOrder[0]).toBeLessThan(mocks.processMessage.mock.invocationCallOrder[0]);

  await act(async () => vi.advanceTimersByTime(2000));
  await submit('Synthetic follow-up');
  expect(mocks.createUser).toHaveBeenCalledOnce();
  expect(mocks.processMessage).toHaveBeenLastCalledWith(expect.arrayContaining([
    { role: 'user', content: 'Synthetic follow-up' },
  ]), guestId, null);
});

it('uses an existing owner without creating a replacement guest', async () => {
  await render(false, guestId);
  await submit('Synthetic existing-user question');
  expect(mocks.createUser).not.toHaveBeenCalled();
  expect(mocks.processMessage).toHaveBeenCalledWith(expect.any(Array), guestId, null);
});

it('does not submit a conversation if guest creation fails', async () => {
  mocks.createUser.mockResolvedValue({ success: false });
  await render(true);
  await submit('Synthetic first question');
  expect(mocks.processMessage).not.toHaveBeenCalled();
  expect(container.textContent).toContain('I encountered an error. Please try again.');
  expect(container.querySelector('textarea')).not.toBeNull();
});

it('submits the selected quick prompt without reading a stale empty draft', async () => {
  await render(true);
  const button = [...container.querySelectorAll('button')].find(element => element.textContent === 'Build muscle');
  expect(button).toBeDefined();
  await act(async () => button!.click());
  await act(async () => vi.advanceTimersByTime(100));
  expect(mocks.processMessage).toHaveBeenCalledWith(expect.arrayContaining([
    { role: 'user', content: 'I want to build muscle and get stronger. I can train 4-5 days per week.' },
  ]), guestId, null);
});

it('submits an imperative prefill with the supplied message', async () => {
  await render(true);
  await act(async () => chatRef.current!.prefillAndSubmit('Synthetic selected goal'));
  await act(async () => vi.advanceTimersByTime(20));
  expect(mocks.processMessage).toHaveBeenCalledWith(expect.arrayContaining([
    { role: 'user', content: 'Synthetic selected goal' },
  ]), guestId, null);
});

it('preserves an immediate prefill when the initial welcome delay finishes', async () => {
  await act(async () => root.render(createElement(ConversationalInterface, {
    userId: '', user: null, preventNavigation: true, ref: chatRef,
  })));
  await act(async () => chatRef.current!.prefillAndSubmit('Synthetic immediate goal'));
  await act(async () => vi.advanceTimersByTime(2000));
  expect(mocks.processMessage).toHaveBeenCalledOnce();
  expect(container.textContent).toContain('Synthetic immediate goal');
  expect(container.textContent).toContain('Synthetic next question');
});

it('allows retry after guest creation rejects unexpectedly', async () => {
  mocks.createUser.mockRejectedValueOnce(new Error('Synthetic network failure'));
  await render(false);
  await submit('Synthetic failed goal');
  expect(mocks.processMessage).not.toHaveBeenCalled();
  await submit('Synthetic retried goal');
  expect(mocks.processMessage).toHaveBeenCalledWith(expect.arrayContaining([
    { role: 'user', content: 'Synthetic retried goal' },
  ]), guestId, null);
});

it('ignores a duplicate prefill while the first request is pending', async () => {
  let finish!: (value: { success: boolean; message: string }) => void;
  mocks.processMessage.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  await render(true);
  await act(async () => {
    chatRef.current!.prefillAndSubmit('Synthetic first goal');
    chatRef.current!.prefillAndSubmit('Synthetic duplicate goal');
  });
  await act(async () => vi.advanceTimersByTime(20));
  expect(mocks.createUser).toHaveBeenCalledOnce();
  expect(mocks.processMessage).toHaveBeenCalledOnce();
  expect(mocks.processMessage).toHaveBeenCalledWith(expect.arrayContaining([
    { role: 'user', content: 'Synthetic first goal' },
  ]), guestId, null);
  await act(async () => finish({ success: true, message: 'Synthetic response' }));
});

it('submits the typed draft with Command+Enter', async () => {
  await render(false, guestId);
  const textarea = container.querySelector('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, 'Synthetic typed goal');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => textarea.dispatchEvent(new KeyboardEvent('keydown', {
    bubbles: true, cancelable: true, key: 'Enter', metaKey: true,
  })));
  expect(mocks.processMessage).toHaveBeenCalledWith(expect.arrayContaining([
    { role: 'user', content: 'Synthetic typed goal' },
  ]), guestId, null);
});
