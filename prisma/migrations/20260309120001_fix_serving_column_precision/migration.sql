-- Fix serving_unit_amount precision (overflow on pathological values)
-- Add serving_data_flagged for manual review of suspicious serving sizes

ALTER TABLE "foods_off"
  ALTER COLUMN "serving_unit_amount" TYPE DECIMAL(12, 3);

ALTER TABLE "foods_off"
  ADD COLUMN "serving_data_flagged" BOOLEAN NOT NULL DEFAULT FALSE;
