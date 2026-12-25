ALTER TABLE "companies"
  ADD COLUMN "archived_from_status" "CompanyStatus",
  ADD COLUMN "restoration_pending" BOOLEAN NOT NULL DEFAULT false;
