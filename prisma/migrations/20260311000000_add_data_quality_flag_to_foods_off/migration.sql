-- AlterTable
ALTER TABLE "foods_off" ADD COLUMN "data_quality_flag" TEXT;

-- CreateIndex (for filtering flagged entries in search queries)
CREATE INDEX "foods_off_data_quality_flag_idx" ON "foods_off" ("data_quality_flag")
WHERE "data_quality_flag" IS NOT NULL;
