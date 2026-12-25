ALTER TABLE "verification_events"
  ADD COLUMN "previous_values" JSONB,
  ADD COLUMN "new_values" JSONB,
  ADD COLUMN "reason" TEXT;
