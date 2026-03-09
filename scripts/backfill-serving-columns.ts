/**
 * Backfill serving_label, serving_unit, serving_unit_amount for foods_off
 *
 * Parses the raw serving_size string into structured columns.
 *
 * Supported formats:
 *   "30g"                  → unit: g,  amount: 30,   label: null
 *   "30.0g"                → unit: g,  amount: 30,   label: null
 *   "30 g"                 → unit: g,  amount: 30,   label: null
 *   "4 oz"                 → unit: oz, amount: 4,    label: null
 *   "240 ml"               → unit: ml, amount: 240,  label: null
 *   "1 portion (112 g)"    → unit: g,  amount: 112,  label: "1 portion"
 *   "1 scoop (30g)"        → unit: g,  amount: 30,   label: "1 scoop"
 *   "3/4 cup (140 g)"      → unit: g,  amount: 140,  label: "3/4 cup"
 *   "1 ONZ (28 g)"         → unit: g,  amount: 28,   label: "1 ONZ"
 *   "0.5 bar (31 g)"       → unit: g,  amount: 31,   label: "0.5 bar"
 *   "1 container (57 g)"   → unit: g,  amount: 57,   label: "1 container"
 *   "236.6 m (8 fl oz)"    → unit: ml, amount: 236.6, label: null
 *
 * Usage:
 *   npx tsx scripts/backfill-serving-columns.ts            # dry run, shows sample
 *   npx tsx scripts/backfill-serving-columns.ts --apply    # apply to local DB
 *   npx tsx scripts/backfill-serving-columns.ts --apply --prod  # apply to prod
 *
 * Prerequisite for prod: vercel env pull .env.production --environment=production
 */

import * as path from 'path';
import * as fs from 'fs';

// Load env
const useProd = process.argv.includes('--prod');
const envFile = useProd ? '.env.production' : '.env.local';
const envPath = path.join(__dirname, '..', envFile);
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf-8');
  for (const line of envContent.split('\n')) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) {
      process.env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, '');
    }
  }
}

import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

const APPLY = process.argv.includes('--apply');
const BATCH_SIZE = 500;

// =============================================================================
// PARSER
// =============================================================================

interface ParsedServing {
  label: string | null;
  unit: string;
  amount: number;
}

/**
 * Parse a raw serving_size string into structured fields.
 * Returns null if unparseable.
 */
function parseServingSize(raw: string | null): ParsedServing | null {
  if (!raw) return null;
  const s = raw.trim();

  // Strategy 1: parenthesised gram value — most reliable
  // Matches: "1 portion (112 g)", "1 scoop (30g)", "0.5 bar (31 g)"
  const parenGrams = s.match(/^(.*?)\s*\(\s*(\d+(?:\.\d+)?)\s*g\s*\)/i);
  if (parenGrams) {
    const label = parenGrams[1].trim() || null;
    const amount = parseFloat(parenGrams[2]);
    if (amount > 0) return { label, unit: 'g', amount };
  }

  // Strategy 2: parenthesised oz value
  // Matches: "236.6 m (8 fl oz)"
  const parenOz = s.match(/^(.*?)\s*\(\s*(\d+(?:\.\d+)?)\s*(?:fl\s*)?oz\s*\)/i);
  if (parenOz) {
    const label = parenOz[1].trim() || null;
    const amount = parseFloat(parenOz[2]);
    if (amount > 0) return { label, unit: 'oz', amount };
  }

  // Strategy 3: parenthesised ml value
  const parenMl = s.match(/^(.*?)\s*\(\s*(\d+(?:\.\d+)?)\s*ml\s*\)/i);
  if (parenMl) {
    const label = parenMl[1].trim() || null;
    const amount = parseFloat(parenMl[2]);
    if (amount > 0) return { label, unit: 'ml', amount };
  }

  // Strategy 4: bare gram value at start — "30g", "30.0g", "30 g", "14.000000000000002g"
  const bareGrams = s.match(/^(\d+(?:\.\d+)?)\s*g\b/i);
  if (bareGrams) {
    const amount = parseFloat(bareGrams[1]);
    if (amount > 0) return { label: null, unit: 'g', amount };
  }

  // Strategy 5: bare oz — "4 oz", "4oz"
  const bareOz = s.match(/^(\d+(?:\.\d+)?)\s*oz\b/i);
  if (bareOz) {
    const amount = parseFloat(bareOz[1]);
    if (amount > 0) return { label: null, unit: 'oz', amount };
  }

  // Strategy 6: bare ml — "240 ml", "240ml"
  const bareMl = s.match(/^(\d+(?:\.\d+)?)\s*ml\b/i);
  if (bareMl) {
    const amount = parseFloat(bareMl[1]);
    if (amount > 0) return { label: null, unit: 'ml', amount };
  }

  // Strategy 7: gram value anywhere in the string — last resort
  // Matches: "1 gram", "30 gram"
  const anyGram = s.match(/(\d+(?:\.\d+)?)\s*gram/i);
  if (anyGram) {
    const amount = parseFloat(anyGram[1]);
    if (amount > 0) return { label: null, unit: 'g', amount };
  }

  return null;
}

// Values above this are suspicious (no realistic food serving exceeds 10kg)
const MAX_REASONABLE_AMOUNT = 10000;

// =============================================================================
// MAIN
// =============================================================================

async function main() {
  console.log(`\n=== Serving Size Backfill ===`);
  console.log(`Mode: ${APPLY ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Target: ${useProd ? 'PRODUCTION' : 'local'}\n`);

  // Count total rows with serving_size set but new columns not yet filled
  const totalResult = await prisma.$queryRaw<[{ count: bigint }]>`
    SELECT COUNT(*) as count
    FROM foods_off
    WHERE serving_size IS NOT NULL
      AND serving_unit IS NULL
  `;
  const total = Number(totalResult[0].count);
  console.log(`Rows to process: ${total.toLocaleString()}`);

  if (total === 0) {
    console.log('Nothing to backfill. Already up to date.');
    await prisma.$disconnect();
    return;
  }

  // Dry run: show a sample of what will be parsed
  if (!APPLY) {
    console.log('\nSample parse (first 25 rows):\n');
    const samples = await prisma.$queryRaw<{ id: string; serving_size: string }[]>`
      SELECT id, serving_size
      FROM foods_off
      WHERE serving_size IS NOT NULL
        AND serving_unit IS NULL
      LIMIT 25
    `;

    let parsed = 0, failed = 0;
    for (const row of samples) {
      const result = parseServingSize(row.serving_size);
      if (result) {
        parsed++;
        console.log(`  ✓  "${row.serving_size}" → label="${result.label ?? ''}" unit=${result.unit} amount=${result.amount}`);
      } else {
        failed++;
        console.log(`  ✗  "${row.serving_size}" → unparseable`);
      }
    }
    console.log(`\nSample: ${parsed} parsed, ${failed} unparseable`);
    console.log('\nRun with --apply to process all rows.');
    await prisma.$disconnect();
    return;
  }

  // Apply: process in batches
  let offset = 0;
  let totalUpdated = 0;
  let totalSkipped = 0;

  while (true) {
    const rows = await prisma.$queryRaw<{ id: string; serving_size: string }[]>`
      SELECT id, serving_size
      FROM foods_off
      WHERE serving_size IS NOT NULL
        AND serving_unit IS NULL
      LIMIT ${BATCH_SIZE}
    `;

    if (rows.length === 0) break;

    // Parse each row
    const updates: { id: string; label: string | null; unit: string; amount: number; flagged: boolean }[] = [];
    const unparseable: string[] = [];

    for (const row of rows) {
      const result = parseServingSize(row.serving_size);
      if (result) {
        // Round to 3 decimal places to fit DECIMAL(12,3) — avoids floating point artifacts
        const amount = Math.round(result.amount * 1000) / 1000;
        const flagged = amount > MAX_REASONABLE_AMOUNT;
        updates.push({ id: row.id, label: result.label, unit: result.unit, amount, flagged });
      } else {
        // Mark as attempted but unparseable so we skip on next run
        unparseable.push(row.id);
      }
    }

    // Batch update parsed rows
    if (updates.length > 0) {
      for (const u of updates) {
        if (u.flagged) {
          // Don't store the suspicious amount — just flag it for manual review
          await prisma.$executeRaw`
            UPDATE foods_off
            SET serving_label = ${u.label},
                serving_unit = ${u.unit},
                serving_unit_amount = NULL,
                serving_data_flagged = TRUE
            WHERE id = ${u.id}::uuid
          `;
        } else {
          await prisma.$executeRaw`
            UPDATE foods_off
            SET serving_label = ${u.label},
                serving_unit = ${u.unit},
                serving_unit_amount = ${u.amount},
                serving_data_flagged = FALSE
            WHERE id = ${u.id}::uuid
          `;
        }
      }
      totalUpdated += updates.length;
    }

    // Mark unparseable rows with a sentinel so we skip them next batch
    if (unparseable.length > 0) {
      for (const id of unparseable) {
        await prisma.$executeRaw`
          UPDATE foods_off
          SET serving_unit = 'unknown'
          WHERE id = ${id}::uuid
        `;
      }
      totalSkipped += unparseable.length;
    }

    offset += rows.length;
    process.stdout.write(`\r  Processed ${offset.toLocaleString()} / ${total.toLocaleString()} rows (${totalUpdated.toLocaleString()} updated, ${totalSkipped.toLocaleString()} skipped)...`);
  }

  console.log(`\n\nDone.`);
  console.log(`  Updated:  ${totalUpdated.toLocaleString()}`);
  console.log(`  Skipped:  ${totalSkipped.toLocaleString()} (unparseable — serving_unit set to "unknown")`);

  // Flagged rows for manual review
  const flagged = await prisma.$queryRaw<{ id: string; serving_size: string; serving_unit_amount: string }[]>`
    SELECT id, serving_size, serving_unit_amount::text
    FROM foods_off
    WHERE serving_data_flagged = TRUE
    ORDER BY serving_unit_amount DESC
    LIMIT 50
  `;
  if (flagged.length > 0) {
    console.log(`\n⚠️  Flagged for review (amount > ${MAX_REASONABLE_AMOUNT}):`);
    for (const r of flagged) {
      console.log(`  [${r.id}]  "${r.serving_size}"  →  ${r.serving_unit_amount}`);
    }
  }

  // Quick stats
  const stats = await prisma.$queryRaw<{ unit: string; count: bigint }[]>`
    SELECT serving_unit, COUNT(*) as count
    FROM foods_off
    WHERE serving_unit IS NOT NULL
    GROUP BY serving_unit
    ORDER BY count DESC
    LIMIT 10
  `;
  console.log('\nUnit distribution after backfill:');
  for (const s of stats) {
    console.log(`  ${s.unit.padEnd(10)} ${Number(s.count).toLocaleString()}`);
  }

  await prisma.$disconnect();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
