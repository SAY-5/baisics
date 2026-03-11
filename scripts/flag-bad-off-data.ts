/**
 * Flag bad data quality in foods_off table.
 *
 * Detects three patterns:
 *
 * 1. "absurd_values" — entries with impossibly high per-100g values
 *    (e.g., >1200 cal/100g, negative macros).
 *
 * 2. "suspect_per_serving" — duplicate food names where one entry has >2.5x
 *    the cal/100g of the other. The higher entry likely has per-serving values
 *    stored in per-100g columns.
 *
 * 3. "suspect_per_serving" — singleton meal-type entries whose cal/100g * serving
 *    exceeds 1200 cal (per-serving values stored as per-100g, no duplicate to compare).
 *
 * Flagged entries are excluded from search by searchLocalOff().
 * Run: npx tsx scripts/flag-bad-off-data.ts [--dry-run]
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * In dry-run mode, count matching rows. Otherwise, update them.
 * Returns the number of rows affected/matched.
 */
async function flagRows(
  label: string,
  flag: string,
  idQuery: string,
  dryRun: boolean
): Promise<void> {
  console.log(`\n--- ${label} ---`);

  if (dryRun) {
    const [{ cnt }] = await prisma.$queryRawUnsafe<{ cnt: bigint }[]>(
      `SELECT COUNT(*) as cnt FROM (${idQuery}) t`
    );
    console.log(`  Would flag: ${cnt} entries`);
  } else {
    const count = await prisma.$executeRawUnsafe(`
      UPDATE foods_off
      SET data_quality_flag = '${flag}'
      WHERE id IN (${idQuery})
    `);
    console.log(`  Flagged: ${count} entries as '${flag}'`);
  }
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  console.log(dryRun ? '=== DRY RUN ===' : '=== FLAGGING BAD DATA ===');

  // Pass 1: Absurd per-100g values (no food has >1200 cal/100g or negative macros)
  await flagRows(
    'Pass 1: Absurd per-100g values',
    'absurd_values',
    `SELECT id FROM foods_off
     WHERE data_quality_flag IS NULL
       AND is_verified = false
       AND (
         calories_per_100g > 1200 OR calories_per_100g < 0
         OR protein_per_100g > 120 OR protein_per_100g < 0
         OR carbs_per_100g > 105 OR carbs_per_100g < 0
         OR fat_per_100g > 105 OR fat_per_100g < 0
       )`,
    dryRun
  );

  // Pass 2: Duplicate names where one entry has >2.5x cal/100g of the other.
  // Same name AND same brand (or both null) — different brands can legitimately differ.
  await flagRows(
    'Pass 2: Per-serving stored as per-100g (duplicates)',
    'suspect_per_serving',
    `SELECT DISTINCT a.id
     FROM foods_off a
     JOIN foods_off b ON
       LOWER(TRIM(a.product_name)) = LOWER(TRIM(b.product_name))
       AND LOWER(COALESCE(TRIM(a.brands), '')) = LOWER(COALESCE(TRIM(b.brands), ''))
       AND a.id != b.id
     WHERE a.data_quality_flag IS NULL
       AND b.data_quality_flag IS NULL
       AND a.is_verified = false
       AND a.calories_per_100g BETWEEN 50 AND 1200
       AND b.calories_per_100g BETWEEN 50 AND 1200
       AND a.calories_per_100g > b.calories_per_100g * 2.5`,
    dryRun
  );

  // Pass 3: Singleton meal-type entries whose per-serving total exceeds 1200 cal.
  // Conservative: only flag when serving_label hints it's a single meal.
  await flagRows(
    'Pass 3: Singleton high-scaled entries (meals)',
    'suspect_per_serving',
    `SELECT f.id
     FROM foods_off f
     WHERE f.data_quality_flag IS NULL
       AND f.is_verified = false
       AND f.serving_unit_amount IS NOT NULL
       AND f.serving_unit_amount::float > 150
       AND f.serving_unit_amount::float < 1000
       AND f.calories_per_100g BETWEEN 200 AND 800
       AND (f.calories_per_100g * f.serving_unit_amount::float / 100) > 1200
       AND (
         f.serving_label ILIKE '%bowl%'
         OR f.serving_label ILIKE '%meal%'
         OR f.serving_label ILIKE '%portion%'
         OR f.serving_label ILIKE '%plate%'
         OR f.serving_label ILIKE '%container%'
         OR f.serving_label ILIKE '%package%'
         OR f.serving_label ILIKE '%tray%'
       )`,
    dryRun
  );

  // Summary
  const [{ cnt }] = await prisma.$queryRawUnsafe<{ cnt: bigint }[]>(
    `SELECT COUNT(*) as cnt FROM foods_off WHERE data_quality_flag IS NOT NULL`
  );
  const totalEntries = await prisma.foodsOff.count();
  console.log(`\n=== Summary ===`);
  console.log(`  Total flagged: ${cnt} / ${totalEntries} entries`);
  console.log(`  Clean entries: ${totalEntries - Number(cnt)}`);

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  prisma.$disconnect();
  process.exit(1);
});
