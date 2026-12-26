ALTER TYPE "JobType" ADD VALUE 'posting_deadline';

ALTER TABLE "posting_branches"
  ADD COLUMN "closed_at" TIMESTAMPTZ(6),
  ADD COLUMN "close_reason" VARCHAR(500),
  ADD CONSTRAINT "posting_branches_close_reason_check"
    CHECK ("close_reason" IS NULL OR "closed_at" IS NOT NULL);
