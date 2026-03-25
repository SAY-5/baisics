-- CreateTable
CREATE TABLE "pending_brand_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "brand_name" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "food_name" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_brand_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pending_brand_reviews_status_idx" ON "pending_brand_reviews"("status");

-- CreateIndex
CREATE INDEX "pending_brand_reviews_created_at_idx" ON "pending_brand_reviews"("created_at");

-- AddForeignKey
ALTER TABLE "pending_brand_reviews" ADD CONSTRAINT "pending_brand_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
