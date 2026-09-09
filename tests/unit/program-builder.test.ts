// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/app/program/create/actions', () => ({ createManualProgram: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/app/program/create/components/WorkoutSection', () => ({
  WorkoutSection: ({ onAddExercise }: { onAddExercise: () => void }) =>
    createElement('button', { type: 'button', onClick: onAddExercise }, 'Select exercise'),
}));
vi.mock('@/components/ExerciseSearchModal', () => ({
  ExerciseSearchModal: ({ isOpen, onSelect }: {
    isOpen: boolean;
    onSelect: (exercise: { id: string; name: string; category: string; equipment: string[] }) => void;
  }) => isOpen ? createElement('button', {
    type: 'button',
    onClick: () => onSelect({
      id: '11111111-1111-4111-8111-111111111111', name: 'Synthetic exercise',
      category: 'Strength', equipment: [],
    }),
  }, 'Use synthetic exercise') : null,
}));

import { ProgramBuilder } from '@/app/program/create/components/ProgramBuilder';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function click(text: string) {
  const button = [...container.querySelectorAll('button')].find(element => element.textContent === text);
  expect(button, `button ${text}`).toBeDefined();
  await act(async () => button!.click());
}

async function fillProgram() {
  const name = container.querySelector<HTMLInputElement>('#name')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(name, 'Two phases');
    name.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await click('Select exercise');
  await click('Use synthetic exercise');
  await act(async () => container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
  await click('DeloadRecovery week');
  await click('Select exercise');
  await click('Use synthetic exercise');
}

it('submits every phase and its duration through the real form handler', async () => {
  const onSave = vi.fn().mockResolvedValue({ programId: 'program-1' });
  await act(async () => root.render(createElement<NonNullable<Parameters<typeof ProgramBuilder>[0]>>(
    ProgramBuilder, { onSave },
  )));
  await fillProgram();
  await act(async () => container.querySelector('form')!.dispatchEvent(
    new Event('submit', { bubbles: true, cancelable: true }),
  ));

  expect(onSave).toHaveBeenCalledOnce();
  const saved = onSave.mock.calls[0][0];
  expect(saved.phases?.map((phase: { name: string; durationWeeks: number; workouts: unknown[] }) => ({
    name: phase.name, durationWeeks: phase.durationWeeks, workoutCount: phase.workouts.length,
  }))).toEqual([
    { name: 'Phase 1', durationWeeks: 4, workoutCount: 1 },
    { name: 'Deload', durationWeeks: 1, workoutCount: 1 },
  ]);
});

it('keeps extra phases visible until they are explicitly removed', async () => {
  await act(async () => root.render(createElement(ProgramBuilder)));
  await fillProgram();
  const toggle = container.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  expect(toggle.disabled).toBe(true);
  await act(async () => toggle.click());
  expect(toggle.checked).toBe(true);
});
