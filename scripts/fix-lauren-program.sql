-- Migration: Fix Lauren's Solidcore program data
-- Program ID: 78bb5e89-3121-4cdb-aec0-e5054daa0996
-- Run against prod: psql "$PROD_DB" -f scripts/fix-lauren-program.sql

BEGIN;

-- 1. Keep current_phase at 1 (she's still in phase 1 even though she's done workouts from P2)
-- No update needed — current_phase is already 1

-- 2. Mark stale in_progress workout logs as completed (they count)
UPDATE workout_logs
SET status = 'completed',
    completed_at = COALESCE(completed_at, started_at)
WHERE program_id = '78bb5e89-3121-4cdb-aec0-e5054daa0996'
  AND status = 'in_progress';

-- 3. Set phase_duration_weeks on all 3 phases (12 weeks / 3 phases = 4 each)
UPDATE workout_plans
SET phase_duration_weeks = 4
WHERE program_id = '78bb5e89-3121-4cdb-aec0-e5054daa0996';

-- 4. Strip "Day N - " prefix from workout names
UPDATE workouts
SET name = regexp_replace(name, '^Day \d+ - ', '')
WHERE workout_plan_id IN (
  SELECT id FROM workout_plans
  WHERE program_id = '78bb5e89-3121-4cdb-aec0-e5054daa0996'
);

-- Verify
SELECT 'program_phase' as check, current_phase::text as value
FROM programs WHERE id = '78bb5e89-3121-4cdb-aec0-e5054daa0996'
UNION ALL
SELECT 'completed_logs', count(*)::text
FROM workout_logs
WHERE program_id = '78bb5e89-3121-4cdb-aec0-e5054daa0996' AND status = 'completed'
UNION ALL
SELECT 'phase_weeks_set', count(*)::text
FROM workout_plans
WHERE program_id = '78bb5e89-3121-4cdb-aec0-e5054daa0996' AND phase_duration_weeks IS NOT NULL
UNION ALL
SELECT 'clean_names', count(*)::text
FROM workouts w
JOIN workout_plans wp ON w.workout_plan_id = wp.id
WHERE wp.program_id = '78bb5e89-3121-4cdb-aec0-e5054daa0996'
  AND w.name NOT LIKE 'Day %';

COMMIT;
