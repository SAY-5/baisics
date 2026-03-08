import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/email';
import { createMissedDayNudgeEmail } from '@/lib/email/templates/missed-day-nudge';
import { createHmac } from 'crypto';
import { startOfDay } from 'date-fns';

// Environment variables required:
//   CRON_SECRET           — Bearer token to authorize this endpoint (set in Vercel)
//   CHECKIN_TOKEN_SECRET  — HMAC-SHA256 key for one-tap email links
//   NEXT_PUBLIC_APP_URL   — base URL (e.g. https://baisics.app)
//
// Vercel cron schedule: "0 23 * * *"  (11pm UTC ≈ 6-7pm US Eastern)
// Configured in vercel.json

type CheckInLevel = 'struggled' | 'on_track' | 'nailed_it';

function generateCheckInToken(userId: string, date: string, level: CheckInLevel): string {
  const secret = process.env.CHECKIN_TOKEN_SECRET;
  if (!secret) throw new Error('CHECKIN_TOKEN_SECRET not configured');
  return createHmac('sha256', secret)
    .update(`${userId}:${date}:${level}`)
    .digest('hex');
}

function buildCheckInUrl(appUrl: string, userId: string, date: string, level: CheckInLevel): string {
  const token = generateCheckInToken(userId, date, level);
  return `${appUrl}/api/nutrition/check-in-redirect?date=${date}&level=${level}&userId=${userId}&token=${token}`;
}

export async function GET(request: Request) {
  // Verify cron secret — fail closed if not configured
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    console.error('[missed-day-nudge] CRON_SECRET not configured — rejecting request');
    return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
  }

  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!process.env.CHECKIN_TOKEN_SECRET) {
    console.error('[missed-day-nudge] CHECKIN_TOKEN_SECRET not configured');
    return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://baisics.app';
  const today = startOfDay(new Date());

  // Date string used in links and notes (YYYY-MM-DD in local/UTC)
  const dateStr = today.toISOString().split('T')[0];

  try {
    // Find users who have logged food in the past 30 days but NOT today.
    // Strategy: get distinct userIds from food_log_entries (FoodLogEntry model)
    // active in last 30 days, excluding those who logged today.
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Users who logged food at least once in past 30 days
    const recentlyActiveEntries = await prisma.foodLogEntry.findMany({
      where: {
        date: { gte: thirtyDaysAgo },
        deletedAt: null,
      },
      select: { userId: true },
      distinct: ['userId'],
    });

    const recentlyActiveUserIds = recentlyActiveEntries.map(e => e.userId);

    if (recentlyActiveUserIds.length === 0) {
      return NextResponse.json({ success: true, sent: 0, skipped: 0, total: 0 });
    }

    // Users who logged food today
    const loggedTodayEntries = await prisma.foodLogEntry.findMany({
      where: {
        date: today,
        deletedAt: null,
        userId: { in: recentlyActiveUserIds },
      },
      select: { userId: true },
      distinct: ['userId'],
    });

    const loggedTodayUserIds = new Set(loggedTodayEntries.map(e => e.userId));

    // Users to nudge: recently active but not logged today
    const userIdsToNudge = recentlyActiveUserIds.filter(id => !loggedTodayUserIds.has(id));

    if (userIdsToNudge.length === 0) {
      console.log('[missed-day-nudge] No users to nudge today');
      return NextResponse.json({ success: true, sent: 0, skipped: 0, total: 0 });
    }

    // Fetch user details (email, name) for nudge recipients
    const users = await prisma.user.findMany({
      where: {
        id: { in: userIdsToNudge },
        email: { not: null },
        emailReminders: true,
      },
      select: {
        id: true,
        email: true,
        name: true,
      },
    });

    console.log(`[missed-day-nudge] ${users.length} users to email out of ${userIdsToNudge.length} eligible`);

    // Send emails concurrently, capturing failures individually
    const results = await Promise.allSettled(
      users.map(async (user) => {
        if (!user.email) {
          return { skipped: true, userId: user.id, reason: 'no_email' };
        }

        const checkInUrls = {
          struggled: buildCheckInUrl(appUrl, user.id, dateStr, 'struggled'),
          on_track: buildCheckInUrl(appUrl, user.id, dateStr, 'on_track'),
          nailed_it: buildCheckInUrl(appUrl, user.id, dateStr, 'nailed_it'),
        };

        const html = createMissedDayNudgeEmail({
          userName: user.name || 'there',
          date: dateStr,
          checkInUrls,
          detailLogUrl: `${appUrl}/nutrition?date=${dateStr}`,
          unsubscribeUrl: `${appUrl}/settings/notifications`,
        });

        const result = await sendEmail({
          to: user.email,
          subject: "Hey, you still have today 💪",
          html,
        });

        if (!result.success) {
          console.error('[missed-day-nudge] Email failed:', {
            userId: user.id,
            error: result.error,
          });
        }

        return { ...result, userId: user.id };
      })
    );

    // Tally results
    const { sent, failed, skipped } = results.reduce(
      (acc, r) => {
        if (r.status === 'rejected') {
          acc.failed++;
        } else if ('skipped' in r.value && r.value.skipped) {
          acc.skipped++;
        } else if ('success' in r.value) {
          r.value.success ? acc.sent++ : acc.failed++;
        }
        return acc;
      },
      { sent: 0, failed: 0, skipped: 0 }
    );

    console.log(
      `[missed-day-nudge] date=${dateStr} sent=${sent} failed=${failed} skipped=${skipped} total=${users.length}`
    );

    return NextResponse.json({
      success: true,
      sent,
      failed,
      skipped,
      total: users.length,
      date: dateStr,
    });
  } catch (error) {
    console.error('[missed-day-nudge] Unexpected error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to send missed-day nudges' },
      { status: 500 }
    );
  }
}
