import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { MealType, FoodSource } from '@prisma/client';
import { updateStreak } from '@/lib/streaks';

type ImportEntry = {
  date: string; // YYYY-MM-DD
  meal: 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';
  name: string;
  brand: string | null;
  servingDescription: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { entries } = body as { entries: ImportEntry[] };

    if (!entries || !Array.isArray(entries) || entries.length === 0) {
      return NextResponse.json(
        { error: 'No entries to import' },
        { status: 400 }
      );
    }

    if (entries.length > 500) {
      return NextResponse.json(
        { error: 'Maximum 500 entries per import' },
        { status: 400 }
      );
    }

    // Runtime validation of entry fields
    const VALID_MEALS = new Set(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']);
    const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
    for (const entry of entries) {
      if (!entry.name || typeof entry.name !== 'string' || entry.name.trim().length === 0) {
        return NextResponse.json({ error: 'Each entry must have a name' }, { status: 400 });
      }
      if (!DATE_RE.test(entry.date)) {
        return NextResponse.json({ error: `Invalid date format: ${entry.date}` }, { status: 400 });
      }
      if (!VALID_MEALS.has(entry.meal)) {
        return NextResponse.json({ error: `Invalid meal type: ${entry.meal}` }, { status: 400 });
      }
    }

    // Parse serving description into size + unit
    function parseServing(desc: string | null): { size: number; unit: string } {
      if (!desc) return { size: 1, unit: 'serving' };
      // Try to extract leading number: "1 cup, cooked" → 1, "cup, cooked"
      const match = desc.match(/^([\d.]+)\s*(.+)/);
      if (match) {
        return { size: parseFloat(match[1]) || 1, unit: match[2].trim() };
      }
      return { size: 1, unit: desc.trim() };
    }

    // Batch create all entries
    const created = await prisma.$transaction(async (tx) => {
      const result = await tx.foodLogEntry.createMany({
        data: entries.map((entry) => {
          const logDate = new Date(entry.date + 'T00:00:00Z');
          const serving = parseServing(entry.servingDescription);

          return {
            userId: session.user.id,
            date: logDate,
            meal: entry.meal as MealType,
            name: entry.name,
            brand: entry.brand || null,
            calories: Math.round(entry.calories),
            protein: parseFloat((entry.protein || 0).toString()),
            carbs: parseFloat((entry.carbs || 0).toString()),
            fat: parseFloat((entry.fat || 0).toString()),
            servingSize: serving.size,
            servingUnit: serving.unit,
            source: FoodSource.SCREENSHOT,
            isApproximate: true,
            notes: 'Imported from MFP screenshot',
          };
        }),
      });

      return result;
    });

    // Auto-create QuickFoods for high-frequency items (3+ occurrences)
    const nameCounts = new Map<string, ImportEntry>();
    const nameFreq = new Map<string, number>();
    for (const entry of entries) {
      const key = entry.name.toLowerCase().trim();
      nameFreq.set(key, (nameFreq.get(key) || 0) + 1);
      if (!nameCounts.has(key)) nameCounts.set(key, entry);
    }

    // Auto-create QuickFoods for frequent items (best-effort, don't fail the import)
    let quickFoodsCreated = 0;
    try {
      const frequentFoods = [...nameFreq.entries()].filter(([, count]) => count >= 3);

      if (frequentFoods.length > 0) {
        const existingQF = await prisma.quickFood.findMany({
          where: {
            userId: session.user.id,
            name: { in: frequentFoods.map(([key]) => {
              const entry = nameCounts.get(key)!;
              return entry.name;
            }) },
          },
          select: { name: true },
        });
        const existingNames = new Set(existingQF.map((qf) => qf.name.toLowerCase().trim()));

        const toCreate = frequentFoods
          .filter(([key]) => !existingNames.has(key))
          .map(([key, count]) => {
            const entry = nameCounts.get(key)!;
            return {
              userId: session.user.id,
              name: entry.name,
              brand: entry.brand || null,
              calories: Math.round(entry.calories),
              protein: parseFloat((entry.protein || 0).toString()),
              carbs: parseFloat((entry.carbs || 0).toString()),
              fat: parseFloat((entry.fat || 0).toString()),
              usageCount: count,
            };
          });

        if (toCreate.length > 0) {
          await prisma.quickFood.createMany({ data: toCreate });
          quickFoodsCreated = toCreate.length;
        }
      }
    } catch (qfError) {
      console.error('QuickFood auto-creation failed (non-fatal):', qfError);
    }

    // Trigger streak updates for each unique date (non-blocking)
    const uniqueDates = [...new Set(entries.map((e) => e.date))];
    for (const dateStr of uniqueDates) {
      const d = new Date(dateStr + 'T00:00:00Z');
      try {
        await updateStreak(session.user.id, d);
      } catch (err) {
        console.error(`Streak update failed for ${dateStr}:`, err);
      }
    }

    return NextResponse.json({
      success: true,
      entriesCreated: created.count,
      daysImported: uniqueDates.length,
      quickFoodsCreated,
    });
  } catch (error) {
    console.error('Error in MFP import confirm route:', error);
    return NextResponse.json(
      { error: 'Failed to import entries' },
      { status: 500 }
    );
  }
}
