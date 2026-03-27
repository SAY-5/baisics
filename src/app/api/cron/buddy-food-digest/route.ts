import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/email';
import { createBuddyNewFoodsEmail } from '@/lib/email/templates/buddy-new-foods';
import { subHours } from 'date-fns';

/**
 * Daily buddy food digest cron endpoint
 * Notifies buddy group members of new recipes and staples added in the last 24 hours.
 *
 * Schedule: 3pm ET daily — 0 20 * * * UTC (EST) / 0 19 * * * UTC (EDT)
 * Using 20:00 UTC as a safe mid-afternoon window year-round.
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    console.error('CRON_SECRET not configured');
    return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
  }

  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const since = subHours(new Date(), 24);

    // Fetch all data upfront — no N+1 queries
    const [groups, allNewRecipes, allNewStaples] = await Promise.all([
      prisma.buddyGroup.findMany({
        include: {
          memberships: {
            include: {
              user: {
                select: { id: true, email: true, name: true, emailReminders: true },
              },
            },
          },
        },
      }),
      prisma.recipe.findMany({
        where: { createdAt: { gte: since } },
        select: {
          userId: true,
          name: true,
          emoji: true,
          calories: true,
          protein: true,
          carbs: true,
          fat: true,
          ingredients: true,
        },
      }),
      prisma.foodStaple.findMany({
        where: { createdAt: { gte: since } },
        select: {
          userId: true,
          name: true,
          emoji: true,
          calories: true,
          protein: true,
          carbs: true,
          fat: true,
        },
      }),
    ]);

    let emailsSent = 0;
    let emailsFailed = 0;
    let groupsProcessed = 0;

    for (const group of groups) {
      const memberIds = new Set(group.memberships.map(m => m.user.id));
      if (memberIds.size < 2) continue;

      // Filter to recipes/staples from this group's members
      const groupRecipes = allNewRecipes.filter(r => r.userId && memberIds.has(r.userId));
      const groupStaples = allNewStaples.filter(s => memberIds.has(s.userId));

      if (groupRecipes.length === 0 && groupStaples.length === 0) continue;
      groupsProcessed++;

      for (const membership of group.memberships) {
        const recipient = membership.user;
        if (!recipient.email || !recipient.emailReminders) continue;

        // Items from OTHER members only
        const buddyRecipes = groupRecipes.filter(r => r.userId !== recipient.id);
        const buddyStaples = groupStaples.filter(s => s.userId !== recipient.id);
        if (buddyRecipes.length === 0 && buddyStaples.length === 0) continue;

        // Group by buddy
        const buddyIds = new Set([
          ...buddyRecipes.map(r => r.userId),
          ...buddyStaples.map(s => s.userId),
        ].filter((id): id is string => id !== null));

        for (const buddyId of buddyIds) {
          const buddy = group.memberships.find(m => m.user.id === buddyId)?.user;
          if (!buddy) continue;

          const items = [
            ...buddyRecipes
              .filter(r => r.userId === buddyId)
              .map(r => ({
                type: 'recipe' as const,
                name: r.name,
                emoji: r.emoji,
                calories: r.calories,
                protein: r.protein,
                carbs: r.carbs,
                fat: r.fat,
                ingredients: Array.isArray(r.ingredients)
                  ? (r.ingredients as Array<{ name: string }>)
                  : [],
              })),
            ...buddyStaples
              .filter(s => s.userId === buddyId)
              .map(s => ({
                type: 'staple' as const,
                name: s.name,
                emoji: s.emoji,
                calories: s.calories,
                protein: s.protein,
                carbs: s.carbs,
                fat: s.fat,
              })),
          ];

          if (items.length === 0) continue;

          const recipientFirst = recipient.name?.split(' ')[0] || 'there';
          const buddyFirst = buddy.name?.split(' ')[0] || 'Your buddy';

          const { subject, html } = createBuddyNewFoodsEmail({
            recipientName: recipientFirst,
            buddyName: buddyFirst,
            items,
          });

          const result = await sendEmail({ to: recipient.email, subject, html });
          if (result.success) {
            emailsSent++;
          } else {
            emailsFailed++;
            console.error('buddy-food-digest send failed:', { to: recipient.email, error: result.error });
          }
        }
      }
    }

    console.log(`Buddy food digest: ${groupsProcessed} groups, ${emailsSent} sent, ${emailsFailed} failed`);
    return NextResponse.json({ ok: true, groupsProcessed, emailsSent, emailsFailed });
  } catch (error) {
    console.error('Buddy food digest error:', error);
    return NextResponse.json({ error: 'Digest failed' }, { status: 500 });
  }
}
