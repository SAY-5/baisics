import { prisma } from './prisma';
import { startOfDay, differenceInDays, subDays, addDays } from 'date-fns';
import { formatDateForAPI, formatUTCDate } from './date-utils';

export interface StreakResult {
  current: number;
  longest: number;
  extended: boolean;
}

export interface StreakGap {
  /** Missed day strings in YYYY-MM-DD format (safe for JSON serialization) */
  missedDays: string[];
  streakBeforeGap: number;
  canRevive: boolean;
}

const MAX_REVIVAL_DAYS = 7;

/**
 * Updates a user's streak.
 * For current-day activity: uses fast path (increment/reset).
 * For backdated activity (backfill): does full recalculation to support revival.
 */
export async function updateStreak(userId: string, activityDate?: Date): Promise<StreakResult> {
  const today = startOfDay(new Date());
  const targetDate = activityDate ? startOfDay(activityDate) : today;

  // If activity is backdated, do a full recalculation — backfill may revive a streak
  if (differenceInDays(today, targetDate) > 0) {
    return recalculateStreak(userId);
  }

  // Fast path for current-day activity
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        streakCurrent: true,
        streakLongest: true,
        streakLastActivityAt: true
      }
    });

    if (!user) throw new Error('User not found');

    const lastActivity = user.streakLastActivityAt
      ? startOfDay(user.streakLastActivityAt)
      : null;

    // First activity ever
    if (!lastActivity) {
      await tx.user.update({
        where: { id: userId },
        data: {
          streakCurrent: 1,
          streakLongest: 1,
          streakLastActivityAt: today
        }
      });
      return { current: 1, longest: 1, extended: true };
    }

    const daysSince = differenceInDays(today, lastActivity);

    // Already logged today
    if (daysSince === 0) {
      return {
        current: user.streakCurrent,
        longest: user.streakLongest,
        extended: false
      };
    }

    // Consecutive day - extend streak
    if (daysSince === 1) {
      const newStreak = user.streakCurrent + 1;
      const newLongest = Math.max(user.streakLongest, newStreak);

      await tx.user.update({
        where: { id: userId },
        data: {
          streakCurrent: newStreak,
          streakLongest: newLongest,
          streakLastActivityAt: today
        }
      });
      return { current: newStreak, longest: newLongest, extended: true };
    }

    // Streak broken - reset to 1
    await tx.user.update({
      where: { id: userId },
      data: {
        streakCurrent: 1,
        streakLastActivityAt: today
      }
    });
    return { current: 1, longest: user.streakLongest, extended: false };
  });
}

/**
 * Get a user's current streak without modifying it.
 * Returns zeros if user not found (with warning log).
 */
export async function getStreak(userId: string): Promise<{ current: number; longest: number }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { streakCurrent: true, streakLongest: true }
  });

  if (!user) {
    console.warn('getStreak called with invalid userId:', userId);
    return { current: 0, longest: 0 };
  }

  return {
    current: user.streakCurrent,
    longest: user.streakLongest
  };
}

/**
 * Get all unique dates a user had qualifying activity (workout, food log, or vibe check).
 * Returns sorted ascending array of date strings (YYYY-MM-DD).
 */
async function getActivityDates(userId: string, since?: Date): Promise<string[]> {
  const where = since ? { gte: since } : undefined;

  const [workouts, foodLogs, pulses, nutritionLogs] = await Promise.all([
    prisma.workoutLog.findMany({
      where: {
        userId,
        completedAt: where ? { ...where } : { not: null },
        status: { in: ['completed', 'skipped'] },
      },
      select: { completedAt: true },
    }),
    prisma.foodLogEntry.findMany({
      where: { userId, date: where },
      select: { date: true },
    }),
    prisma.dailyPulse.findMany({
      where: { userId, date: where },
      select: { date: true },
    }),
    prisma.nutritionLog.findMany({
      where: { userId, date: where },
      select: { date: true },
    }),
  ]);

  const dateSet = new Set<string>();

  for (const w of workouts) {
    // completedAt is a full DateTime — use local timezone formatter
    if (w.completedAt) dateSet.add(formatDateForAPI(w.completedAt));
  }
  for (const f of foodLogs) {
    // date is @db.Date — Prisma returns midnight UTC, use UTC formatter
    dateSet.add(formatUTCDate(f.date));
  }
  for (const p of pulses) {
    // date is @db.Date — Prisma returns midnight UTC, use UTC formatter
    dateSet.add(formatUTCDate(p.date));
  }
  for (const n of nutritionLogs) {
    // date is @db.Date — Prisma returns midnight UTC, use UTC formatter
    dateSet.add(formatUTCDate(n.date));
  }

  return Array.from(dateSet).sort();
}

/**
 * Recalculate streak from actual activity data.
 * Walks backward from today counting consecutive days with any qualifying activity.
 * Updates the user's streak fields and returns the result.
 */
export async function recalculateStreak(userId: string): Promise<StreakResult> {
  const dates = await getActivityDates(userId);
  if (dates.length === 0) {
    await prisma.user.update({
      where: { id: userId },
      data: { streakCurrent: 0, streakLongest: 0, streakLastActivityAt: null },
    });
    return { current: 0, longest: 0, extended: false };
  }

  const today = formatDateForAPI(new Date());
  const dateSet = new Set(dates);

  // Walk backward from today
  let current = 0;
  let checkDate = today;

  // Allow today to not have activity yet (streak still alive from yesterday)
  if (!dateSet.has(checkDate)) {
    checkDate = formatDateForAPI(subDays(new Date(checkDate + 'T00:00:00'), 1));
    if (!dateSet.has(checkDate)) {
      // No activity today or yesterday — streak is 0
      current = 0;
    }
  }

  if (dateSet.has(checkDate)) {
    current = 1;
    let prev = formatDateForAPI(subDays(new Date(checkDate + 'T00:00:00'), 1));
    while (dateSet.has(prev)) {
      current++;
      prev = formatDateForAPI(subDays(new Date(prev + 'T00:00:00'), 1));
    }
  }

  // Calculate longest streak from all dates
  let longest = 0;
  let run = 1;
  for (let i = 1; i < dates.length; i++) {
    const prevDate = new Date(dates[i - 1] + 'T00:00:00');
    const currDate = new Date(dates[i] + 'T00:00:00');
    if (differenceInDays(currDate, prevDate) === 1) {
      run++;
    } else {
      longest = Math.max(longest, run);
      run = 1;
    }
  }
  longest = Math.max(longest, run);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { streakLongest: true },
  });
  longest = Math.max(longest, user?.streakLongest || 0);

  const lastDate = dates[dates.length - 1];
  await prisma.user.update({
    where: { id: userId },
    data: {
      streakCurrent: current,
      streakLongest: longest,
      streakLastActivityAt: new Date(lastDate + 'T00:00:00'),
    },
  });

  return { current, longest, extended: false };
}

/**
 * Detect a revivable streak gap.
 * Returns missed days (up to MAX_REVIVAL_DAYS) and whether the streak can be revived.
 */
export async function getStreakGap(userId: string): Promise<StreakGap | null> {
  const dates = await getActivityDates(userId);
  const today = formatDateForAPI(new Date());
  const dateSet = new Set(dates);

  // Find the last activity date
  let lastActivityDate: string | null = null;
  if (dateSet.has(today)) {
    // User is active today — no gap
    return null;
  }

  // Check yesterday (1-day grace period)
  const yesterday = formatDateForAPI(subDays(new Date(), 1));
  if (dateSet.has(yesterday)) {
    // Only 1 day gap (today) — grace period, no revival needed
    return null;
  }

  // Find the most recent activity date
  for (let i = dates.length - 1; i >= 0; i--) {
    if (dates[i] <= today) {
      lastActivityDate = dates[i];
      break;
    }
  }

  if (!lastActivityDate) return null;

  const gapStart = addDays(new Date(lastActivityDate + 'T00:00:00'), 1);
  const gapDays = differenceInDays(new Date(today + 'T00:00:00'), new Date(lastActivityDate + 'T00:00:00')) - 1;

  if (gapDays < 1 || gapDays > MAX_REVIVAL_DAYS) return null;

  // Calculate streak before the gap
  let streakBeforeGap = 1;
  const lastIdx = dates.indexOf(lastActivityDate);
  for (let i = lastIdx - 1; i >= 0; i--) {
    const prevDate = new Date(dates[i] + 'T00:00:00');
    const currDate = new Date(dates[i + 1] + 'T00:00:00');
    if (differenceInDays(currDate, prevDate) === 1) {
      streakBeforeGap++;
    } else {
      break;
    }
  }

  // Build list of missed days as YYYY-MM-DD strings (safe for JSON serialization)
  const missedDays: string[] = [];
  for (let i = 0; i < gapDays; i++) {
    const day = addDays(gapStart, i);
    const dayStr = formatDateForAPI(day);
    if (!dateSet.has(dayStr)) {
      missedDays.push(dayStr);
    }
  }

  if (missedDays.length === 0) return null;

  return {
    missedDays,
    streakBeforeGap,
    canRevive: true,
  };
}
