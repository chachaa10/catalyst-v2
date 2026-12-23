-- Scheduled transitions, program-term cohort settings and program-level Adviser ownership.

ALTER TABLE "academic_terms"
  ADD COLUMN "auto_activate_at" TIMESTAMPTZ(6),
  ADD COLUMN "auto_close_at" TIMESTAMPTZ(6);

CREATE TABLE "program_cohort_settings" (
  "id" BIGSERIAL NOT NULL,
  "slug" VARCHAR(160) NOT NULL,
  "term_id" BIGINT NOT NULL,
  "program_id" BIGINT NOT NULL,
  "required_hours" INTEGER NOT NULL,
  "pef_threshold_hours" INTEGER NOT NULL,
  "credit_ceiling_hours" INTEGER,
  "override_justification" TEXT,
  "override_by_id" BIGINT,
  "locked_at" TIMESTAMPTZ(6),
  "locked_by_id" BIGINT,
  "created_by_id" BIGINT NOT NULL,
  "updated_by_id" BIGINT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "program_cohort_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "program_cohort_settings_slug_key" ON "program_cohort_settings"("slug");
CREATE UNIQUE INDEX "uq_program_cohort_settings_term_program" ON "program_cohort_settings"("term_id", "program_id");
CREATE INDEX "idx_program_cohort_settings_term_id" ON "program_cohort_settings"("term_id");
CREATE INDEX "idx_program_cohort_settings_program_id" ON "program_cohort_settings"("program_id");

ALTER TABLE "program_cohort_settings"
  ADD CONSTRAINT "ProgramCohortSettings_term_id_fkey"
  FOREIGN KEY ("term_id") REFERENCES "academic_terms"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT "ProgramCohortSettings_program_id_fkey"
  FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT "ProgramCohortSettings_override_by_id_fkey"
  FOREIGN KEY ("override_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT "ProgramCohortSettings_locked_by_id_fkey"
  FOREIGN KEY ("locked_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT "ProgramCohortSettings_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT "ProgramCohortSettings_updated_by_id_fkey"
  FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "placements"
  ADD COLUMN "pef_threshold_hours_snapshot" INTEGER,
  ADD COLUMN "credit_ceiling_hours_snapshot" INTEGER;

INSERT INTO "program_cohort_settings" (
  "slug", "term_id", "program_id", "required_hours", "pef_threshold_hours",
  "credit_ceiling_hours", "locked_at", "created_by_id"
)
SELECT
  LEFT(t."code" || ':' || p."abbreviation", 160),
  t."id",
  p."id",
  p."required_hours_default",
  p."required_hours_default",
  NULL,
  CASE WHEN t."status" = 'active' THEN CURRENT_TIMESTAMP ELSE NULL END,
  COALESCE(t."created_by_id", p."created_by_id", (SELECT "id" FROM "users" WHERE "role" = 'admin' AND "status" = 'active' LIMIT 1))
FROM "academic_terms" t
CROSS JOIN "programs" p
WHERE t."status" IN ('upcoming', 'active')
  AND p."status" = 'active'
  AND p."archived_at" IS NULL
  AND t."archived_at" IS NULL
  AND (t."created_by_id" IS NOT NULL OR p."created_by_id" IS NOT NULL OR EXISTS (SELECT 1 FROM "users" WHERE "role" = 'admin' AND "status" = 'active'))
ON CONFLICT ("term_id", "program_id") DO NOTHING;

UPDATE "placements" pl
SET "pef_threshold_hours_snapshot" = pl."required_hours_snapshot"
WHERE pl."pef_threshold_hours_snapshot" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_one_active_program_adviser"
  ON "adviser_assignments"("term_id", "program_id")
  WHERE "status" = 'active' AND "program_id" IS NOT NULL AND "section_id" IS NULL;
