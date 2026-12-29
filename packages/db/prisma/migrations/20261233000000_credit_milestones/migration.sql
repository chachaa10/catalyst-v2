ALTER TABLE "placements"
  ADD COLUMN "pef_unlocked_at" TIMESTAMPTZ(6),
  ADD COLUMN "credit_target_reached_at" TIMESTAMPTZ(6);
