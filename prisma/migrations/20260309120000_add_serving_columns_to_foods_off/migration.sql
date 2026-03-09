-- Add structured serving size columns to foods_off
-- Parses the raw serving_size string (e.g. "1 portion (112 g)", "30g", "4 oz")
-- into structured fields for reliable macro math and unit-flexible display.

ALTER TABLE "foods_off"
  ADD COLUMN "serving_label"         TEXT,
  ADD COLUMN "serving_unit"          VARCHAR(10),
  ADD COLUMN "serving_unit_amount"   DECIMAL(12, 3),
  ADD COLUMN "serving_data_flagged"  BOOLEAN NOT NULL DEFAULT FALSE;
