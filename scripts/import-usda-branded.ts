/**
 * Import USDA Branded Foods CSV data into foods_off table
 *
 * Downloads: https://fdc.nal.usda.gov/download-datasets
 *   → "Branded Foods" CSV zip → unzip to get branded_food.csv, food.csv, food_nutrient.csv
 *
 * Three-phase approach:
 *   Phase 1: Load food.csv into Map<fdc_id, {description, publicationDate}>
 *   Phase 2: Stream food_nutrient.csv, build Map<fdc_id, {cal, prot, carb, fat}>
 *   Phase 3: Stream branded_food.csv, join with maps, validate, batch-upsert
 *
 * Usage:
 *   npx tsx scripts/import-usda-branded.ts --dir ./usda-data                  # Dry run (local)
 *   npx tsx scripts/import-usda-branded.ts --dir ./usda-data --apply          # Apply (local)
 *   npx tsx scripts/import-usda-branded.ts --dir ./usda-data --apply --prod   # Apply (prod)
 *
 * Prerequisite for prod: vercel env pull .env.production --environment=production
 */
import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";

// Load env from appropriate file (must happen before PrismaClient import)
const useProd = process.argv.includes("--prod");
const envFile = useProd ? ".env.production" : ".env.local";
const envPath = path.join(__dirname, "..", envFile);

if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, "utf-8");
  for (const line of envContent.split("\n")) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) {
      process.env[match[1].trim()] = match[2]
        .trim()
        .replace(/^["']|["']$/g, "");
    }
  }
  // Map legacy env var names to DATABASE_URL if needed (prod uses POSTGRES_PRISMA_URL)
  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL =
      process.env.POSTGRES_PRISMA_URL ||
      process.env.POSTGRES_URL ||
      "";
  }
  if (!process.env.DIRECT_URL) {
    process.env.DIRECT_URL =
      process.env.POSTGRES_URL_NON_POOLING ||
      process.env.DATABASE_URL ||
      "";
  }
  console.log(`Loaded env from ${envFile}`);
} else {
  console.log(`Warning: ${envFile} not found`);
}

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const BATCH_SIZE = 1000;
const PROGRESS_INTERVAL = 10_000;

// Nutrient IDs we care about (per 100g values)
const NUTRIENT_CALORIES = 1008;
const NUTRIENT_PROTEIN = 1003;
const NUTRIENT_CARBS = 1005;
const NUTRIENT_FAT = 1004;
const RELEVANT_NUTRIENTS = new Set([NUTRIENT_CALORIES, NUTRIENT_PROTEIN, NUTRIENT_CARBS, NUTRIENT_FAT]);

// Quality thresholds
const MAX_CALORIES_PER_100G = 1200;

interface FoodInfo {
  description: string;
  publicationDate: string;
}

interface Macros {
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

interface AcceptedRow {
  code: string;
  product_name: string;
  brands: string | null;
  calories_per_100g: number | null;
  protein_per_100g: number | null;
  carbs_per_100g: number | null;
  fat_per_100g: number | null;
  serving_size: string | null;
  serving_label: string | null;
  serving_unit: string | null;
  serving_unit_amount: number | null;
}

/**
 * Sanitize string for Postgres — strip null bytes and control chars
 */
function sanitize(v: string): string {
  return v.replace(/\0/g, "").replace(/[\x01-\x08\x0B\x0C\x0E-\x1F]/g, "");
}

/**
 * Parse a CSV line handling quoted fields with commas and escaped quotes
 */
function parseCSVLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++; // skip escaped quote
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        fields.push(current);
        current = "";
      } else {
        current += ch;
      }
    }
  }
  fields.push(current);
  return fields;
}

/**
 * Create a readline interface for a CSV file
 */
function createCSVReader(filePath: string) {
  return readline.createInterface({
    input: fs.createReadStream(filePath, { encoding: "utf-8" }),
    crlfDelay: Infinity,
  });
}

/**
 * Parse header line and return column name → index map
 */
function parseHeader(headerLine: string): Map<string, number> {
  const cols = parseCSVLine(headerLine);
  const map = new Map<string, number>();
  for (let i = 0; i < cols.length; i++) {
    map.set(cols[i].trim().replace(/^"/, "").replace(/"$/, ""), i);
  }
  return map;
}

/**
 * Phase 1: Load food.csv into a Map keyed by fdc_id
 */
async function loadFoodMap(dirPath: string): Promise<Map<number, FoodInfo>> {
  const filePath = path.join(dirPath, "food.csv");
  if (!fs.existsSync(filePath)) {
    console.error(`Error: food.csv not found in ${dirPath}`);
    process.exit(1);
  }

  console.log("Phase 1: Loading food.csv...");
  const map = new Map<number, FoodInfo>();
  const rl = createCSVReader(filePath);
  let headerMap: Map<string, number> | null = null;
  let count = 0;

  for await (const line of rl) {
    if (!headerMap) {
      headerMap = parseHeader(line);
      continue;
    }

    const fields = parseCSVLine(line);
    const fdcIdIdx = headerMap.get("fdc_id");
    const descIdx = headerMap.get("description");
    const pubDateIdx = headerMap.get("publication_date");

    if (fdcIdIdx === undefined || descIdx === undefined) continue;

    const fdcId = parseInt(fields[fdcIdIdx], 10);
    if (isNaN(fdcId)) continue;

    map.set(fdcId, {
      description: fields[descIdx]?.trim() || "",
      publicationDate: pubDateIdx !== undefined ? (fields[pubDateIdx]?.trim() || "") : "",
    });

    count++;
    if (count % 100_000 === 0) {
      console.log(`  food.csv: ${count} rows loaded`);
    }
  }

  console.log(`  food.csv: ${count} total rows loaded`);
  return map;
}

/**
 * Phase 2: Stream food_nutrient.csv, build macros map
 * Only keeps nutrient IDs 1003, 1004, 1005, 1008
 */
async function loadNutrientMap(dirPath: string): Promise<Map<number, Macros>> {
  const filePath = path.join(dirPath, "food_nutrient.csv");
  if (!fs.existsSync(filePath)) {
    console.error(`Error: food_nutrient.csv not found in ${dirPath}`);
    process.exit(1);
  }

  console.log("Phase 2: Streaming food_nutrient.csv (filtering to macro nutrients)...");
  const map = new Map<number, Macros>();
  const rl = createCSVReader(filePath);
  let headerMap: Map<string, number> | null = null;
  let processed = 0;
  let kept = 0;

  for await (const line of rl) {
    if (!headerMap) {
      headerMap = parseHeader(line);
      continue;
    }

    processed++;

    const fields = parseCSVLine(line);
    const fdcIdIdx = headerMap.get("fdc_id");
    const nutrientIdIdx = headerMap.get("nutrient_id");
    const amountIdx = headerMap.get("amount");

    if (fdcIdIdx === undefined || nutrientIdIdx === undefined || amountIdx === undefined) continue;

    const nutrientId = parseInt(fields[nutrientIdIdx], 10);
    if (!RELEVANT_NUTRIENTS.has(nutrientId)) continue;

    const fdcId = parseInt(fields[fdcIdIdx], 10);
    const amount = parseFloat(fields[amountIdx]);
    if (isNaN(fdcId) || isNaN(amount)) continue;

    let macros = map.get(fdcId);
    if (!macros) {
      macros = { calories: null, protein: null, carbs: null, fat: null };
      map.set(fdcId, macros);
    }

    switch (nutrientId) {
      case NUTRIENT_CALORIES: macros.calories = amount; break;
      case NUTRIENT_PROTEIN:  macros.protein = amount;  break;
      case NUTRIENT_CARBS:    macros.carbs = amount;    break;
      case NUTRIENT_FAT:      macros.fat = amount;      break;
    }

    kept++;
    if (processed % 1_000_000 === 0) {
      console.log(`  food_nutrient.csv: processed=${processed} kept=${kept}`);
    }
  }

  console.log(`  food_nutrient.csv: processed=${processed} kept=${kept} unique_foods=${map.size}`);
  return map;
}

/**
 * Validate macros: at least one non-zero value, no negatives, calories within range
 */
function hasValidMacros(macros: Macros): boolean {
  const values = [macros.calories, macros.protein, macros.carbs, macros.fat];
  let hasNonZero = false;
  for (const v of values) {
    if (v !== null && v < 0) return false;
    if (v !== null && v > 0) hasNonZero = true;
  }
  if (!hasNonZero) return false;
  if (macros.calories !== null && macros.calories > MAX_CALORIES_PER_100G) return false;
  return true;
}

/**
 * Parse USDA serving size fields into our schema format
 */
function parseServing(
  servingSize: string,
  servingSizeUnit: string,
  householdServing: string
): { label: string | null; unit: string | null; amount: number | null } {
  const amount = parseFloat(servingSize);
  const unit = servingSizeUnit?.trim().toLowerCase() || null;
  const label = householdServing?.trim() || null;

  if (isNaN(amount) || amount <= 0) {
    return { label, unit: null, amount: null };
  }

  return { label, unit, amount };
}

async function flushBatch(batch: AcceptedRow[], dryRun: boolean): Promise<number> {
  if (batch.length === 0 || dryRun) return 0;

  // Dedupe within batch — keep last occurrence (latest by insertion order)
  const seen = new Map<string, number>();
  for (let i = 0; i < batch.length; i++) {
    seen.set(batch[i].code, i);
  }
  const deduped = [...seen.values()].sort((a, b) => a - b).map((i) => batch[i]);

  const COLS_PER_ROW = 11;
  const params: (string | number | boolean | null)[] = [];
  const valueRows: string[] = [];

  for (let i = 0; i < deduped.length; i++) {
    const r = deduped[i];
    const p = i * COLS_PER_ROW;
    valueRows.push(
      `(gen_random_uuid(), $${p+1}, $${p+2}, $${p+3}, $${p+4}, $${p+5}, $${p+6}, $${p+7}, $${p+8}, $${p+9}, $${p+10}, $${p+11}, false, false, NOW(), true)`
    );
    params.push(
      sanitize(r.code),
      sanitize(r.product_name),
      r.brands ? sanitize(r.brands) : null,
      r.calories_per_100g,
      r.protein_per_100g,
      r.carbs_per_100g,
      r.fat_per_100g,
      r.serving_size ? sanitize(r.serving_size) : null,
      r.serving_label ? sanitize(r.serving_label) : null,
      r.serving_unit,
      r.serving_unit_amount,
    );
  }

  // Upsert: insert new rows as verified, update existing non-verified rows.
  // ON CONFLICT always updates so re-runs refresh data correctly.
  const sql = `
    INSERT INTO foods_off (id, code, product_name, brands, calories_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, serving_size, serving_label, serving_unit, serving_unit_amount, serving_data_flagged, is_community, imported_at, is_verified)
    VALUES ${valueRows.join(",\n")}
    ON CONFLICT (code) DO UPDATE SET
      product_name = EXCLUDED.product_name,
      brands = EXCLUDED.brands,
      calories_per_100g = EXCLUDED.calories_per_100g,
      protein_per_100g = EXCLUDED.protein_per_100g,
      carbs_per_100g = EXCLUDED.carbs_per_100g,
      fat_per_100g = EXCLUDED.fat_per_100g,
      serving_size = EXCLUDED.serving_size,
      serving_label = EXCLUDED.serving_label,
      serving_unit = EXCLUDED.serving_unit,
      serving_unit_amount = EXCLUDED.serving_unit_amount,
      imported_at = EXCLUDED.imported_at,
      is_verified = true
  `;

  const result = await prisma.$executeRawUnsafe(sql, ...params);
  return result;
}

/**
 * Phase 3: Stream branded_food.csv, join with food + nutrient maps, upsert
 */
async function importBranded(
  dirPath: string,
  foodMap: Map<number, FoodInfo>,
  nutrientMap: Map<number, Macros>,
  dryRun: boolean
) {
  const filePath = path.join(dirPath, "branded_food.csv");
  if (!fs.existsSync(filePath)) {
    console.error(`Error: branded_food.csv not found in ${dirPath}`);
    process.exit(1);
  }

  console.log("Phase 3: Streaming branded_food.csv, joining and upserting...");
  const rl = createCSVReader(filePath);
  let headerMap: Map<string, number> | null = null;

  let processed = 0;
  let accepted = 0;
  let skippedNoGtin = 0;
  let skippedNoFood = 0;
  let skippedNoMacros = 0;
  let skippedInvalidMacros = 0;
  let inserted = 0;
  let batch: AcceptedRow[] = [];

  for await (const line of rl) {
    if (!headerMap) {
      headerMap = parseHeader(line);
      continue;
    }

    processed++;

    const fields = parseCSVLine(line);
    const get = (col: string) => {
      const idx = headerMap!.get(col);
      return idx !== undefined ? (fields[idx]?.trim() || "") : "";
    };

    // Extract fields
    const fdcId = parseInt(get("fdc_id"), 10);
    const gtin = get("gtin_upc");
    const brandOwner = get("brand_owner");
    const brandName = get("brand_name");
    const servingSizeRaw = get("serving_size");
    const servingSizeUnit = get("serving_size_unit");
    const householdServing = get("household_serving_fulltext");

    // Must have a GTIN/barcode
    if (!gtin) {
      skippedNoGtin++;
    } else if (!foodMap.get(fdcId)?.description) {
      // Must have food info (name)
      skippedNoFood++;
    } else if (!nutrientMap.get(fdcId)) {
      // Must have macros
      skippedNoMacros++;
    } else if (!hasValidMacros(nutrientMap.get(fdcId)!)) {
      // Validate macros
      skippedInvalidMacros++;
    } else {
      // All checks passed — accept row
      const foodInfo = foodMap.get(fdcId)!;
      const macros = nutrientMap.get(fdcId)!;
      const serving = parseServing(servingSizeRaw, servingSizeUnit, householdServing);
      const brands = brandName || brandOwner || null;
      const servingSizeStr = servingSizeRaw && servingSizeUnit
        ? `${servingSizeRaw} ${servingSizeUnit}`.trim()
        : null;

      accepted++;
      batch.push({
        code: gtin,
        product_name: foodInfo.description,
        brands,
        calories_per_100g: macros.calories,
        protein_per_100g: macros.protein,
        carbs_per_100g: macros.carbs,
        fat_per_100g: macros.fat,
        serving_size: servingSizeStr,
        serving_label: serving.label,
        serving_unit: serving.unit,
        serving_unit_amount: serving.amount,
      });

      // Flush batch — ON CONFLICT handles cross-batch dedup
      if (batch.length >= BATCH_SIZE) {
        const count = await flushBatch(batch, dryRun);
        inserted += count;
        batch = [];
      }
    }

    // Progress — single location, fires exactly once per interval
    if (processed % PROGRESS_INTERVAL === 0) {
      console.log(
        `  processed=${processed} accepted=${accepted} inserted=${inserted}`
      );
    }
  }

  // Flush remaining
  if (batch.length > 0) {
    const count = await flushBatch(batch, dryRun);
    inserted += count;
  }

  // Summary
  console.log(`\n=== SUMMARY ===`);
  console.log(`  Total processed:      ${processed}`);
  console.log(`  Accepted:             ${accepted}`);
  console.log(`  Skipped (no GTIN):    ${skippedNoGtin}`);
  console.log(`  Skipped (no food):    ${skippedNoFood}`);
  console.log(`  Skipped (no macros):  ${skippedNoMacros}`);
  console.log(`  Skipped (bad macros): ${skippedInvalidMacros}`);
  console.log(`  Inserted/Updated:     ${dryRun ? "(dry run, none applied)" : inserted}`);

  // Sample rows
  if (!dryRun && inserted > 0) {
    console.log(`\n=== SAMPLE ROWS ===`);
    const samples = await prisma.$queryRawUnsafe<
      Array<{
        code: string;
        product_name: string;
        brands: string | null;
        calories_per_100g: number | null;
        protein_per_100g: number | null;
        is_verified: boolean;
      }>
    >(
      `SELECT code, product_name, brands, calories_per_100g, protein_per_100g, is_verified
       FROM foods_off WHERE is_verified = true ORDER BY RANDOM() LIMIT 5`
    );
    for (const row of samples) {
      console.log(
        `  ${row.code} | ${row.product_name} | ${row.brands ?? "(no brand)"} | ${row.calories_per_100g ?? "?"}kcal | ${row.protein_per_100g ?? "?"}g protein | verified=${row.is_verified}`
      );
    }
  }
}

async function main() {
  const dryRun = !process.argv.includes("--apply");
  console.log(dryRun ? "\n=== DRY RUN ===" : "\n=== APPLYING TO DATABASE ===");

  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_PRISMA_URL || "";
  const isProduction =
    dbUrl.includes("neon") ||
    dbUrl.includes("supabase") ||
    dbUrl.includes("pooler");
  console.log(`Target: ${isProduction ? "PRODUCTION" : "LOCAL"}`);

  // Get --dir argument
  const dirIdx = process.argv.indexOf("--dir");
  if (dirIdx === -1 || !process.argv[dirIdx + 1]) {
    console.error(
      "Usage: npx tsx scripts/import-usda-branded.ts --dir <path-to-usda-csv-dir> [--apply] [--prod]"
    );
    process.exit(1);
  }
  const dirPath = path.resolve(process.argv[dirIdx + 1]);

  if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
    console.error(`Error: directory not found: ${dirPath}`);
    process.exit(1);
  }
  console.log(`CSV directory: ${dirPath}\n`);

  // Phase 1: Load food names
  const foodMap = await loadFoodMap(dirPath);

  // Phase 2: Load nutrient data
  const nutrientMap = await loadNutrientMap(dirPath);

  // Phase 3: Stream branded foods and upsert
  await importBranded(dirPath, foodMap, nutrientMap, dryRun);

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
