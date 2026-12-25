-- CreateEnum
CREATE TYPE "DuplicateReviewStatus" AS ENUM ('possible', 'confirmed', 'dismissed');

-- CreateTable
CREATE TABLE "company_duplicate_reviews" (
    "id" BIGSERIAL NOT NULL,
    "institution_id" BIGINT NOT NULL,
    "reference" TEXT NOT NULL,
    "company_id" BIGINT NOT NULL,
    "candidate_company_id" BIGINT NOT NULL,
    "status" "DuplicateReviewStatus" NOT NULL DEFAULT 'possible',
    "reasons" TEXT[],
    "reason" TEXT,
    "resolved_by_id" BIGINT,
    "resolved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "company_duplicate_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "company_duplicate_reviews_reference_candidate_company_id_key" ON "company_duplicate_reviews"("reference", "candidate_company_id");

-- CreateIndex
CREATE INDEX "company_duplicate_reviews_institution_id_reference_idx" ON "company_duplicate_reviews"("institution_id", "reference");

-- CreateIndex
CREATE INDEX "company_duplicate_reviews_company_id_idx" ON "company_duplicate_reviews"("company_id");

-- CreateIndex
CREATE INDEX "company_duplicate_reviews_candidate_company_id_idx" ON "company_duplicate_reviews"("candidate_company_id");

-- AddForeignKey
ALTER TABLE "company_duplicate_reviews" ADD CONSTRAINT "company_duplicate_reviews_reference_fkey" FOREIGN KEY ("reference") REFERENCES "verification_requests"("reference") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_duplicate_reviews" ADD CONSTRAINT "company_duplicate_reviews_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_duplicate_reviews" ADD CONSTRAINT "company_duplicate_reviews_candidate_company_id_fkey" FOREIGN KEY ("candidate_company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_duplicate_reviews" ADD CONSTRAINT "company_duplicate_reviews_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
