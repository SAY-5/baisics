import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { database, transaction } = vi.hoisted(() => ({
  database: { $transaction: vi.fn(), user: { findUnique: vi.fn() } },
  transaction: { user: { findUnique: vi.fn(), update: vi.fn() } },
}));

vi.mock('@/lib/prisma', () => ({ prisma: database }));

import { getStreak, updateStreak } from '@/lib/streaks';

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  database.$transaction.mockImplementation(callback => callback(transaction));
  transaction.user.update.mockResolvedValue({});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// Production uses local calendar days. Local date fixtures preserve that contract
// in every host timezone, and real date-fns handles short/long days across DST.
describe('updateStreak', () => {
  it.each([
    {
      name: 'starts the first streak', today: '2024-01-15T10:00:00', last: null,
      current: 0, longest: 0, result: { current: 1, longest: 1, extended: true },
      write: { streakCurrent: 1, streakLongest: 1 },
    },
    {
      name: 'leaves another activity on the same day unchanged',
      today: '2024-01-15T20:00:00', last: '2024-01-15T08:00:00',
      current: 5, longest: 10, result: { current: 5, longest: 10, extended: false }, write: null,
    },
    {
      name: 'extends consecutive calendar days',
      today: '2024-01-15T10:00:00', last: '2024-01-14T10:00:00',
      current: 5, longest: 10, result: { current: 6, longest: 10, extended: true },
      write: { streakCurrent: 6, streakLongest: 10 },
    },
    {
      name: 'records a new longest streak',
      today: '2024-01-15T10:00:00', last: '2024-01-14T10:00:00',
      current: 10, longest: 10, result: { current: 11, longest: 11, extended: true },
      write: { streakCurrent: 11, streakLongest: 11 },
    },
    {
      name: 'extends across local midnight even less than 24 hours apart',
      today: '2024-01-15T00:30:00', last: '2024-01-14T23:30:00',
      current: 2, longest: 5, result: { current: 3, longest: 5, extended: true },
      write: { streakCurrent: 3, streakLongest: 5 },
    },
    {
      name: 'resets after a missed day while preserving the longest streak',
      today: '2024-01-15T10:00:00', last: '2024-01-13T10:00:00',
      current: 5, longest: 10, result: { current: 1, longest: 10, extended: false },
      write: { streakCurrent: 1 },
    },
    {
      name: 'resets after a long gap while preserving the longest streak',
      today: '2024-02-01T10:00:00', last: '2024-01-01T10:00:00',
      current: 100, longest: 100, result: { current: 1, longest: 100, extended: false },
      write: { streakCurrent: 1 },
    },
    {
      name: 'extends across a year boundary',
      today: '2024-01-01T12:00:00', last: '2023-12-31T12:00:00',
      current: 5, longest: 5, result: { current: 6, longest: 6, extended: true },
      write: { streakCurrent: 6, streakLongest: 6 },
    },
    {
      name: 'extends across a month boundary',
      today: '2024-02-01T12:00:00', last: '2024-01-31T12:00:00',
      current: 3, longest: 3, result: { current: 4, longest: 4, extended: true },
      write: { streakCurrent: 4, streakLongest: 4 },
    },
    {
      name: 'extends after the 23-hour spring DST day',
      today: '2024-03-11T12:00:00', last: '2024-03-10T12:00:00',
      current: 3, longest: 3, result: { current: 4, longest: 4, extended: true },
      write: { streakCurrent: 4, streakLongest: 4 },
    },
    {
      name: 'extends after the 25-hour autumn DST day',
      today: '2024-11-04T12:00:00', last: '2024-11-03T12:00:00',
      current: 3, longest: 3, result: { current: 4, longest: 4, extended: true },
      write: { streakCurrent: 4, streakLongest: 4 },
    },
  ])('$name', async ({ today, last, current, longest, result, write }) => {
    vi.setSystemTime(new Date(today));
    transaction.user.findUnique.mockResolvedValue({
      streakCurrent: current, streakLongest: longest,
      streakLastActivityAt: last ? new Date(last) : null,
    });

    await expect(updateStreak('synthetic-user')).resolves.toEqual(result);

    expect(database.$transaction).toHaveBeenCalledOnce();
    expect(transaction.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'synthetic-user' },
      select: { streakCurrent: true, streakLongest: true, streakLastActivityAt: true },
    });
    if (write) {
      const localMidnight = new Date(today);
      localMidnight.setHours(0, 0, 0, 0);
      expect(transaction.user.update).toHaveBeenCalledExactlyOnceWith({
        where: { id: 'synthetic-user' },
        data: { ...write, streakLastActivityAt: localMidnight },
      });
    } else {
      expect(transaction.user.update).not.toHaveBeenCalled();
    }
  });

  it('rejects an unknown user without writing', async () => {
    transaction.user.findUnique.mockResolvedValue(null);
    await expect(updateStreak('missing-user')).rejects.toThrow('User not found');
    expect(transaction.user.update).not.toHaveBeenCalled();
  });

  it('propagates a failed transaction write instead of reporting a saved streak', async () => {
    transaction.user.findUnique.mockResolvedValue({
      streakCurrent: 0, streakLongest: 0, streakLastActivityAt: null,
    });
    transaction.user.update.mockRejectedValue(new Error('Synthetic write failure'));
    await expect(updateStreak('synthetic-user')).rejects.toThrow('Synthetic write failure');
  });
});

describe('getStreak', () => {
  it('returns zeros and warns for an unknown user', async () => {
    database.user.findUnique.mockResolvedValue(null);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(getStreak('missing-user')).resolves.toEqual({ current: 0, longest: 0 });
    expect(warn).toHaveBeenCalledWith('getStreak called with invalid userId:', 'missing-user');
    expect(database.$transaction).not.toHaveBeenCalled();
  });

  it('reads the requested user without modifying the streak', async () => {
    database.user.findUnique.mockResolvedValue({ streakCurrent: 5, streakLongest: 10 });
    await expect(getStreak('synthetic-user')).resolves.toEqual({ current: 5, longest: 10 });
    expect(database.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'synthetic-user' }, select: { streakCurrent: true, streakLongest: true },
    });
    expect(database.$transaction).not.toHaveBeenCalled();
    expect(transaction.user.update).not.toHaveBeenCalled();
  });
});
