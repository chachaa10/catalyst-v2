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

CREATE UNIQUE INDEX IF NOT EXISTS "uq_one_active_program_adviser"
  ON "adviser_assignments"("term_id", "program_id")
  WHERE "status" = 'active' AND "program_id" IS NOT NULL AND "section_id" IS NULL;
