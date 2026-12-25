ALTER TABLE "companies"
  ADD COLUMN "vacant_at" TIMESTAMPTZ(6),
  ADD COLUMN "vacancy_reason" TEXT;
