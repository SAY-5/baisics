-- AlterTable
ALTER TABLE "quick_foods" ADD COLUMN "barcode" TEXT;

-- Index for barcode lookups (user's scanned foods)
CREATE INDEX "quick_foods_barcode_idx" ON "quick_foods"("barcode") WHERE "barcode" IS NOT NULL;
