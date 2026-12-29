ALTER TABLE "placements"
  ADD COLUMN "narrative_precheck" TEXT NOT NULL DEFAULT 'optional' CHECK ("narrative_precheck" IN ('disabled','optional','required')),
  ADD COLUMN "narrative_recorded_at" TIMESTAMPTZ(6),
  ADD COLUMN "narrative_approved_at" TIMESTAMPTZ(6),
  ADD COLUMN "narrative_prechecked_at" TIMESTAMPTZ(6),
  ADD CONSTRAINT "narrative_approval_requires_receipt" CHECK ("narrative_approved_at" IS NULL OR "narrative_recorded_at" IS NOT NULL);

CREATE TABLE "narrative_reviews" (
  "id" BIGSERIAL PRIMARY KEY,
  "placement_id" BIGINT NOT NULL REFERENCES "placements"("id") ON DELETE CASCADE,
  "adviser_id" BIGINT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "action" TEXT NOT NULL,
  "revision" INTEGER,
  "feedback" TEXT,
  "reviewed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "narrative_reviews_placement_id_id_idx" ON "narrative_reviews"("placement_id","id");
