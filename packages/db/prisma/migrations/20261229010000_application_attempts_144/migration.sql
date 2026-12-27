ALTER TABLE "postings"
  ADD COLUMN "application_requirements" JSONB;

ALTER TABLE "applications"
  ADD COLUMN "branch_id" BIGINT,
  ADD COLUMN "endorsement_file_id" BIGINT,
  ADD COLUMN "acknowledged_at" TIMESTAMPTZ(6),
  ADD COLUMN "acknowledgment_text" TEXT,
  ADD COLUMN "acknowledgment_version" VARCHAR(20),
  ADD COLUMN "terms_snapshot" JSONB,
  ADD COLUMN "documents_snapshot" JSONB;

CREATE INDEX "idx_applications_branch_id" ON "applications" ("branch_id");
CREATE INDEX "idx_applications_endorsement_file_id" ON "applications" ("endorsement_file_id");

ALTER TABLE "applications"
  ADD CONSTRAINT "applications_branch_id_fkey"
    FOREIGN KEY ("branch_id") REFERENCES "posting_branches" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT "applications_endorsement_file_id_fkey"
    FOREIGN KEY ("endorsement_file_id") REFERENCES "files" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;

CREATE TABLE "application_drafts" (
  "id" BIGSERIAL PRIMARY KEY,
  "student_id" BIGINT NOT NULL,
  "posting_id" BIGINT NOT NULL,
  "branch_id" BIGINT,
  "cover_note" TEXT,
  "resume_file_id" BIGINT,
  "endorsement_file_id" BIGINT,
  "requirement_files" JSONB,
  "step" INT NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "application_drafts_step_check" CHECK ("step" BETWEEN 1 AND 3),
  CONSTRAINT "application_drafts_student_id_fkey"
    FOREIGN KEY ("student_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "application_drafts_posting_id_fkey"
    FOREIGN KEY ("posting_id") REFERENCES "postings" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "application_drafts_branch_id_fkey"
    FOREIGN KEY ("branch_id") REFERENCES "posting_branches" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "application_drafts_resume_file_id_fkey"
    FOREIGN KEY ("resume_file_id") REFERENCES "files" ("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  CONSTRAINT "application_drafts_endorsement_file_id_fkey"
    FOREIGN KEY ("endorsement_file_id") REFERENCES "files" ("id") ON DELETE SET NULL ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX "uq_application_draft_student_posting"
  ON "application_drafts" ("student_id", "posting_id");
CREATE INDEX "idx_application_drafts_posting_id" ON "application_drafts" ("posting_id");
CREATE INDEX "idx_application_drafts_branch_id" ON "application_drafts" ("branch_id");
CREATE INDEX "idx_application_drafts_resume_file_id" ON "application_drafts" ("resume_file_id");
CREATE INDEX "idx_application_drafts_endorsement_file_id" ON "application_drafts" ("endorsement_file_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_one_ongoing_application"
  ON "applications" ("student_id", "posting_id")
  WHERE "status" IN ('submitted', 'under_review', 'shortlisted', 'offered', 'offer_declined', 'expired');
