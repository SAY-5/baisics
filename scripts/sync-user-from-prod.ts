/**
 * Sync a user's workout program data from prod to local dev.
 *
 * Pulls all program-related data (plans, workouts, exercises, logs, nutrition)
 * and inserts locally with new UUIDs, maintaining FK relationships.
 *
 * Usage:
 *   npx tsx scripts/sync-user-from-prod.ts --email user@example.com --local-email test@test.baisics.app
 *
 * Prerequisites:
 *   - PROD_DATABASE_URL env var set (or in .env.local)
 *   - Local Supabase running on port 54332
 *   - npm install pg @types/pg (if not already installed)
 */

import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import { Client } from "pg";

// ---------------------------------------------------------------------------
// Load .env.local
// ---------------------------------------------------------------------------
const envPath = path.join(__dirname, "..", ".env.local");
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, "utf-8");
  for (const line of envContent.split("\n")) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      const val = match[2].trim().replace(/^["']|["']$/g, "");
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
  console.log("Loaded .env.local");
}

// ---------------------------------------------------------------------------
// Parse CLI args
// ---------------------------------------------------------------------------
function getArg(name: string): string | undefined {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx === -1 || idx + 1 >= process.argv.length) return undefined;
  return process.argv[idx + 1];
}

const prodEmail = getArg("email");
const localEmail = getArg("local-email");

if (!prodEmail || !localEmail) {
  console.error("Usage: npx tsx scripts/sync-user-from-prod.ts --email <prod-email> --local-email <local-email>");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// DB connections
// ---------------------------------------------------------------------------
function stripQueryParams(url: string): string {
  const idx = url.indexOf("?");
  return idx === -1 ? url : url.substring(0, idx);
}

const prodUrl = stripQueryParams(process.env.PROD_DATABASE_URL || "");
const localUrl = "postgresql://postgres:postgres@127.0.0.1:54332/postgres";

if (!prodUrl) {
  console.error("PROD_DATABASE_URL not set in environment or .env.local");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// UUID mapping
// ---------------------------------------------------------------------------
const idMap = new Map<string, string>();

function mapId(oldId: string): string {
  if (!oldId) return oldId;
  let newId = idMap.get(oldId);
  if (!newId) {
    newId = crypto.randomUUID();
    idMap.set(oldId, newId);
  }
  return newId;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
type Row = Record<string, unknown>;

async function query(client: Client, sql: string, params: unknown[] = []): Promise<Row[]> {
  const res = await client.query(sql, params);
  return res.rows;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  console.log(`\nProd email : ${prodEmail}`);
  console.log(`Local email: ${localEmail}\n`);

  const prod = new Client({ connectionString: prodUrl, ssl: { rejectUnauthorized: false } });
  const local = new Client({ connectionString: localUrl });

  await prod.connect();
  console.log("Connected to prod");
  await local.connect();
  console.log("Connected to local\n");

  try {
    // -----------------------------------------------------------------------
    // 1. Find prod user
    // -----------------------------------------------------------------------
    const [prodUser] = await query(prod, `SELECT * FROM users WHERE email = $1`, [prodEmail]);
    if (!prodUser) {
      console.error(`User ${prodEmail} not found in prod`);
      process.exit(1);
    }
    console.log(`Found prod user: ${prodUser.name || prodUser.email} (${prodUser.id})`);

    const prodUserId = prodUser.id as string;
    mapId(prodUserId); // pre-register in idMap (may be overridden if local user exists)

    // -----------------------------------------------------------------------
    // 2. Fetch all prod data
    // -----------------------------------------------------------------------
    const programs = await query(prod,
      `SELECT * FROM programs WHERE user_id = $1 OR created_by = $1`, [prodUserId]);
    console.log(`  Programs: ${programs.length}`);

    const programIds = programs.map((p) => p.id as string);
    if (programIds.length === 0) {
      console.log("No programs found — nothing to sync.");
      return;
    }

    const workoutPlans = await query(prod,
      `SELECT * FROM workout_plans WHERE program_id = ANY($1)`, [programIds]);
    console.log(`  Workout plans: ${workoutPlans.length}`);

    const planIds = workoutPlans.map((wp) => wp.id as string);

    const workouts = planIds.length > 0
      ? await query(prod, `SELECT * FROM workouts WHERE workout_plan_id = ANY($1)`, [planIds])
      : [];
    console.log(`  Workouts: ${workouts.length}`);

    const workoutIds = workouts.map((w) => w.id as string);

    const exercises = workoutIds.length > 0
      ? await query(prod, `SELECT * FROM exercises WHERE workout_id = ANY($1)`, [workoutIds])
      : [];
    console.log(`  Exercises: ${exercises.length}`);

    const workoutLogs = await query(prod,
      `SELECT * FROM workout_logs WHERE program_id = ANY($1) AND user_id = $2`, [programIds, prodUserId]);
    console.log(`  Workout logs: ${workoutLogs.length}`);

    const logIds = workoutLogs.map((wl) => wl.id as string);

    const exerciseLogs = logIds.length > 0
      ? await query(prod, `SELECT * FROM exercise_logs WHERE workout_log_id = ANY($1)`, [logIds])
      : [];
    console.log(`  Exercise logs: ${exerciseLogs.length}`);

    const exerciseLogIds = exerciseLogs.map((el) => el.id as string);

    const setLogs = exerciseLogIds.length > 0
      ? await query(prod, `SELECT * FROM set_logs WHERE exercise_log_id = ANY($1)`, [exerciseLogIds])
      : [];
    console.log(`  Set logs: ${setLogs.length}`);

    const nutritionPlans = await query(prod,
      `SELECT * FROM nutrition_plans WHERE program_id = ANY($1)`, [programIds]);
    console.log(`  Nutrition plans: ${nutritionPlans.length}`);

    // -----------------------------------------------------------------------
    // 3. Insert into local DB (in a transaction)
    // -----------------------------------------------------------------------
    console.log("\n--- Inserting into local DB ---\n");

    await local.query("BEGIN");

    // 3a. Upsert local user
    const [existingUser] = await query(local,
      `SELECT id FROM users WHERE email = $1`, [localEmail]);

    if (existingUser) {
      const existingId = existingUser.id as string;
      console.log(`Local user exists (${existingId}), cleaning up old programs...`);

      // Delete in dependency order
      await local.query(`
        DELETE FROM set_logs WHERE exercise_log_id IN (
          SELECT el.id FROM exercise_logs el
          JOIN workout_logs wl ON el.workout_log_id = wl.id
          WHERE wl.user_id = $1
        )`, [existingId]);
      await local.query(`
        DELETE FROM exercise_logs WHERE workout_log_id IN (
          SELECT id FROM workout_logs WHERE user_id = $1
        )`, [existingId]);
      await local.query(`DELETE FROM workout_logs WHERE user_id = $1`, [existingId]);
      await local.query(`DELETE FROM nutrition_plans WHERE program_id IN (
        SELECT id FROM programs WHERE user_id = $1 OR created_by = $1
      )`, [existingId]);
      await local.query(`
        DELETE FROM exercises WHERE workout_id IN (
          SELECT w.id FROM workouts w
          JOIN workout_plans wp ON w.workout_plan_id = wp.id
          WHERE wp.program_id IN (SELECT id FROM programs WHERE user_id = $1 OR created_by = $1)
        )`, [existingId]);
      await local.query(`
        DELETE FROM workouts WHERE workout_plan_id IN (
          SELECT wp.id FROM workout_plans wp
          WHERE wp.program_id IN (SELECT id FROM programs WHERE user_id = $1 OR created_by = $1)
        )`, [existingId]);
      await local.query(`
        DELETE FROM workout_plans WHERE program_id IN (
          SELECT id FROM programs WHERE user_id = $1 OR created_by = $1
        )`, [existingId]);
      await local.query(`DELETE FROM programs WHERE user_id = $1 OR created_by = $1`, [existingId]);

      // Update user metadata from prod
      await local.query(
        `UPDATE users SET name = $1, updated_at = NOW() WHERE id = $2`,
        [prodUser.name, existingId]
      );

      // Use existing local user's ID for all mappings
      idMap.set(prodUserId, existingId);
      console.log(`Cleaned up. Re-using local user ID: ${existingId}\n`);
    } else {
      // Create new user
      const localUserId = mapId(prodUserId);
      await local.query(
        `INSERT INTO users (id, email, name, created_at, updated_at)
         VALUES ($1, $2, $3, NOW(), NOW())`,
        [localUserId, localEmail, prodUser.name]
      );
      console.log(`Created local user: ${localEmail} (${localUserId})\n`);
    }

    const finalUserId = idMap.get(prodUserId)!;

    // 3b. Programs
    for (const p of programs) {
      const newId = mapId(p.id as string);
      await local.query(
        `INSERT INTO programs (
          id, name, slug, description, created_by, user_id, active,
          source, is_template, is_public, current_phase,
          category, difficulty, duration_weeks, days_per_week,
          equipment, goals, tags,
          created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11,
          $12, $13, $14, $15,
          $16, $17, $18,
          $19, $20
        )`,
        [
          newId,
          p.name,
          null, // slug — skip to avoid unique conflicts
          p.description,
          finalUserId, // created_by
          finalUserId, // user_id
          p.active,
          p.source,
          p.is_template ?? false,
          false, // is_public — keep private locally
          p.current_phase ?? 1,
          p.category,
          p.difficulty,
          p.duration_weeks,
          p.days_per_week,
          p.equipment ?? [],
          p.goals ?? [],
          p.tags ?? [],
          p.created_at,
          p.updated_at,
        ]
      );
    }
    console.log(`Inserted ${programs.length} programs`);

    // 3c. Workout Plans
    for (const wp of workoutPlans) {
      const newId = mapId(wp.id as string);
      await local.query(
        `INSERT INTO workout_plans (
          id, user_id, program_id, phase, days_per_week,
          daily_calories, protein_grams, carb_grams, fat_grams,
          phase_name, phase_duration_weeks, phase_explanation, phase_expectations,
          phase_key_points, progression_protocol, split_type, created_at
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9,
          $10, $11, $12, $13,
          $14, $15, $16, $17
        )`,
        [
          newId,
          finalUserId,
          mapId(wp.program_id as string),
          wp.phase ?? 1,
          wp.days_per_week,
          wp.daily_calories,
          wp.protein_grams,
          wp.carb_grams,
          wp.fat_grams,
          wp.phase_name,
          wp.phase_duration_weeks,
          wp.phase_explanation,
          wp.phase_expectations,
          wp.phase_key_points ?? [],
          wp.progression_protocol ?? [],
          wp.split_type,
          wp.created_at,
        ]
      );
    }
    console.log(`Inserted ${workoutPlans.length} workout plans`);

    // 3d. Workouts
    for (const w of workouts) {
      const newId = mapId(w.id as string);
      await local.query(
        `INSERT INTO workouts (id, name, focus, warmup, cooldown, workout_plan_id, day_number, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          newId,
          w.name,
          w.focus,
          w.warmup,
          w.cooldown,
          mapId(w.workout_plan_id as string),
          w.day_number,
          w.created_at,
        ]
      );
    }
    console.log(`Inserted ${workouts.length} workouts`);

    // 3e. Exercises — need to map exercise_library_id to local IDs
    // Build a name→id lookup from the local exercise_library so FK is valid
    const localExerciseLib = await query(local, `SELECT id, name FROM exercise_library`);
    const libNameToId = new Map<string, string>();
    for (const row of localExerciseLib) {
      libNameToId.set((row.name as string).toLowerCase(), row.id as string);
    }

    let exercisesMapped = 0;
    let exercisesSkippedLib = 0;

    for (const e of exercises) {
      const newId = mapId(e.id as string);

      // Try to find matching exercise_library entry locally by name
      let localLibId = libNameToId.get((e.name as string).toLowerCase());
      if (!localLibId) {
        // Fallback: use the prod exercise_library_id directly (might exist if libraries are synced)
        const [localLib] = await query(local,
          `SELECT id FROM exercise_library WHERE id = $1`, [e.exercise_library_id]);
        localLibId = localLib?.id as string | undefined;
      }

      if (!localLibId) {
        exercisesSkippedLib++;
        // Create a placeholder entry in exercise_library so FK is satisfied
        const placeholderId = crypto.randomUUID();
        const [row] = await query(local,
          `INSERT INTO exercise_library (id, name, category) VALUES ($1, $2, 'synced')
           ON CONFLICT (name) DO UPDATE SET category = exercise_library.category
           RETURNING id`,
          [placeholderId, e.name]
        );
        localLibId = row.id as string;
        libNameToId.set((e.name as string).toLowerCase(), localLibId);
      }

      await local.query(
        `INSERT INTO exercises (
          id, workout_id, exercise_library_id, name, sets, reps,
          rest_period, intensity, measure_type, measure_value, measure_unit,
          notes, instructions, sort_order, created_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11,
          $12, $13, $14, $15
        )`,
        [
          newId,
          mapId(e.workout_id as string),
          localLibId,
          e.name,
          e.sets ?? 1,
          e.reps,
          e.rest_period ?? 0,
          e.intensity,
          e.measure_type ?? "REPS",
          e.measure_value,
          e.measure_unit,
          e.notes,
          e.instructions ?? [],
          e.sort_order ?? 0,
          e.created_at,
        ]
      );
      exercisesMapped++;
    }
    console.log(`Inserted ${exercisesMapped} exercises (${exercisesSkippedLib} needed placeholder library entries)`);

    // 3f. Workout Logs
    for (const wl of workoutLogs) {
      const newId = mapId(wl.id as string);
      await local.query(
        `INSERT INTO workout_logs (
          id, user_id, workout_id, program_id,
          started_at, completed_at, status, quick_log, quick_log_expiry
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          newId,
          finalUserId,
          mapId(wl.workout_id as string),
          mapId(wl.program_id as string),
          wl.started_at,
          wl.completed_at,
          wl.status ?? "completed",
          wl.quick_log ?? false,
          wl.quick_log_expiry,
        ]
      );
    }
    console.log(`Inserted ${workoutLogs.length} workout logs`);

    // 3g. Exercise Logs
    for (const el of exerciseLogs) {
      const newId = mapId(el.id as string);
      await local.query(
        `INSERT INTO exercise_logs (id, workout_log_id, exercise_id, started_at, completed_at, notes)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          newId,
          mapId(el.workout_log_id as string),
          mapId(el.exercise_id as string),
          el.started_at,
          el.completed_at,
          el.notes,
        ]
      );
    }
    console.log(`Inserted ${exerciseLogs.length} exercise logs`);

    // 3h. Set Logs
    for (const sl of setLogs) {
      const newId = mapId(sl.id as string);
      await local.query(
        `INSERT INTO set_logs (id, exercise_log_id, set_number, weight, reps, notes, completed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          newId,
          mapId(sl.exercise_log_id as string),
          sl.set_number,
          sl.weight,
          sl.reps,
          sl.notes,
          sl.completed_at,
        ]
      );
    }
    console.log(`Inserted ${setLogs.length} set logs`);

    // 3i. Nutrition Plans
    for (const np of nutritionPlans) {
      const newId = mapId(np.id as string);
      await local.query(
        `INSERT INTO nutrition_plans (
          id, user_id, program_id, phase_number,
          daily_calories, protein_grams, carb_grams, fat_grams,
          rest_day_calories, rest_day_protein, rest_day_carbs, rest_day_fat,
          effective_date, end_date, created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4,
          $5, $6, $7, $8,
          $9, $10, $11, $12,
          $13, $14, $15, $16
        )`,
        [
          newId,
          np.program_id ? null : finalUserId,
          np.program_id ? mapId(np.program_id as string) : null,
          np.phase_number ?? 1,
          np.daily_calories,
          np.protein_grams,
          np.carb_grams,
          np.fat_grams,
          np.rest_day_calories,
          np.rest_day_protein,
          np.rest_day_carbs,
          np.rest_day_fat,
          np.effective_date,
          np.end_date,
          np.created_at,
          np.updated_at ?? np.created_at,
        ]
      );
    }
    console.log(`Inserted ${nutritionPlans.length} nutrition plans`);

    await local.query("COMMIT");

    // -----------------------------------------------------------------------
    // Summary
    // -----------------------------------------------------------------------
    console.log("\n========================================");
    console.log("  Sync complete!");
    console.log("========================================");
    console.log(`  User       : ${localEmail}`);
    console.log(`  Programs   : ${programs.length}`);
    console.log(`  Plans      : ${workoutPlans.length}`);
    console.log(`  Workouts   : ${workouts.length}`);
    console.log(`  Exercises  : ${exercisesMapped}`);
    console.log(`  Workout logs  : ${workoutLogs.length}`);
    console.log(`  Exercise logs : ${exerciseLogs.length}`);
    console.log(`  Set logs      : ${setLogs.length}`);
    console.log(`  Nutrition plans: ${nutritionPlans.length}`);
    console.log("========================================\n");
  } catch (err) {
    await local.query("ROLLBACK").catch((rollbackErr) => {
      console.error("ROLLBACK failed (local DB may have partial data):", rollbackErr.message);
    });
    throw err;
  } finally {
    await prod.end();
    await local.end();
  }
}

main().catch((err) => {
  console.error("\nFATAL:", err);
  process.exit(1);
});
