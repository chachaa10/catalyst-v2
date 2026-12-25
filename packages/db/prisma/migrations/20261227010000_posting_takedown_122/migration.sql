ALTER TABLE "postings"
  ADD COLUMN "takedown_status" VARCHAR(20),
  ADD COLUMN "takedown_category" VARCHAR(40),
  ADD COLUMN "takedown_explanation" TEXT,
  ADD COLUMN "takedown_at" TIMESTAMPTZ(6),
  ADD COLUMN "taken_down_by_id" BIGINT,
  ADD COLUMN "takedown_requested_at" TIMESTAMPTZ(6),
  ADD COLUMN "takedown_reviewed_at" TIMESTAMPTZ(6),
  ADD COLUMN "takedown_reviewed_by_id" BIGINT,
  ADD COLUMN "takedown_review_note" TEXT;
