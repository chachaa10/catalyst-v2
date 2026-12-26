ALTER TABLE "applications"
  ADD COLUMN "withdrawal_reason" TEXT,
  ADD COLUMN "withdrawn_at" TIMESTAMPTZ(6),
  ADD COLUMN "read_at" TIMESTAMPTZ(6);

CREATE INDEX "idx_applications_posting_id_read_at"
  ON "applications" ("posting_id", "read_at");
