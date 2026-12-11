-- Views dependent on columns whose type is recreated or that are dropped
-- below (enum recreates for the pruned `inactive` values, notification
-- email-lifecycle columns moving to `jobs`) must be dropped first:
-- PostgreSQL refuses to alter/drop a column used by a view. Views are
-- re-applied separately (views.sql refresh), not in this migration.
DROP VIEW IF EXISTS vw_adviser_advisees;
DROP VIEW IF EXISTS vw_company_verification_queue;
DROP VIEW IF EXISTS vw_email_due_notifications;
DROP VIEW IF EXISTS vw_overdue_requirements;
DROP VIEW IF EXISTS vw_placement_approval_queue;
DROP VIEW IF EXISTS vw_placement_compliance;
DROP VIEW IF EXISTS vw_thread_inbox;
DROP VIEW IF EXISTS vw_user_admin_roster;

-- Partial indexes whose predicates compare rows against the enum types
-- recreated below (adviser_assignments/users/requirements `status`)
-- likewise block the type change (old/new enum have no equality
-- operator). They are recreated with their updated definitions in the
-- hand-written section at the end of this migration.
DROP INDEX IF EXISTS uq_active_adviser_assignment;
DROP INDEX IF EXISTS uq_one_active_admin;
DROP INDEX IF EXISTS uq_current_requirement;

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('pending', 'processing', 'retry', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "JobType" AS ENUM ('email_notification', 'file_scan', 'export_generation', 'storage_reconciliation', 'retention_purge');

-- AlterEnum
BEGIN;
CREATE TYPE "AdviserAssignmentStatus_new" AS ENUM ('active', 'revoked', 'superseded');
ALTER TABLE "public"."adviser_assignments" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "adviser_assignments" ALTER COLUMN "status" TYPE "AdviserAssignmentStatus_new" USING ("status"::text::"AdviserAssignmentStatus_new");
ALTER TYPE "AdviserAssignmentStatus" RENAME TO "AdviserAssignmentStatus_old";
ALTER TYPE "AdviserAssignmentStatus_new" RENAME TO "AdviserAssignmentStatus";
DROP TYPE "public"."AdviserAssignmentStatus_old";
ALTER TABLE "adviser_assignments" ALTER COLUMN "status" SET DEFAULT 'active';
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "AnnouncementStatus_new" AS ENUM ('draft', 'published', 'archived');
ALTER TABLE "public"."announcements" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "announcements" ALTER COLUMN "status" TYPE "AnnouncementStatus_new" USING ("status"::text::"AnnouncementStatus_new");
ALTER TYPE "AnnouncementStatus" RENAME TO "AnnouncementStatus_old";
ALTER TYPE "AnnouncementStatus_new" RENAME TO "AnnouncementStatus";
DROP TYPE "public"."AnnouncementStatus_old";
ALTER TABLE "announcements" ALTER COLUMN "status" SET DEFAULT 'draft';
COMMIT;

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ApplicationStatus" ADD VALUE 'offer_accepted';
ALTER TYPE "ApplicationStatus" ADD VALUE 'offer_declined';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'company_suspension';
ALTER TYPE "NotificationType" ADD VALUE 'weekly_report_review';

-- AlterEnum
BEGIN;
CREATE TYPE "RepresentativeStatus_new" AS ENUM ('active', 'replaced');
ALTER TABLE "public"."company_representatives" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "company_representatives" ALTER COLUMN "status" TYPE "RepresentativeStatus_new" USING ("status"::text::"RepresentativeStatus_new");
ALTER TYPE "RepresentativeStatus" RENAME TO "RepresentativeStatus_old";
ALTER TYPE "RepresentativeStatus_new" RENAME TO "RepresentativeStatus";
DROP TYPE "public"."RepresentativeStatus_old";
ALTER TABLE "company_representatives" ALTER COLUMN "status" SET DEFAULT 'active';
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "RequirementStatus_new" AS ENUM ('active', 'archived');
ALTER TABLE "public"."requirements" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "requirements" ALTER COLUMN "status" TYPE "RequirementStatus_new" USING ("status"::text::"RequirementStatus_new");
ALTER TYPE "RequirementStatus" RENAME TO "RequirementStatus_old";
ALTER TYPE "RequirementStatus_new" RENAME TO "RequirementStatus";
DROP TYPE "public"."RequirementStatus_old";
ALTER TABLE "requirements" ALTER COLUMN "status" SET DEFAULT 'active';
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "SectionStatus_new" AS ENUM ('active', 'archived');
ALTER TABLE "public"."sections" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "sections" ALTER COLUMN "status" TYPE "SectionStatus_new" USING ("status"::text::"SectionStatus_new");
ALTER TYPE "SectionStatus" RENAME TO "SectionStatus_old";
ALTER TYPE "SectionStatus_new" RENAME TO "SectionStatus";
DROP TYPE "public"."SectionStatus_old";
ALTER TABLE "sections" ALTER COLUMN "status" SET DEFAULT 'active';
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "TermStatus_new" AS ENUM ('upcoming', 'active', 'closed', 'archived');
ALTER TABLE "public"."academic_terms" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "academic_terms" ALTER COLUMN "status" TYPE "TermStatus_new" USING ("status"::text::"TermStatus_new");
ALTER TYPE "TermStatus" RENAME TO "TermStatus_old";
ALTER TYPE "TermStatus_new" RENAME TO "TermStatus";
DROP TYPE "public"."TermStatus_old";
ALTER TABLE "academic_terms" ALTER COLUMN "status" SET DEFAULT 'upcoming';
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "ThreadStatus_new" AS ENUM ('open', 'closed', 'archived');
ALTER TABLE "public"."communication_threads" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "communication_threads" ALTER COLUMN "status" TYPE "ThreadStatus_new" USING ("status"::text::"ThreadStatus_new");
ALTER TYPE "ThreadStatus" RENAME TO "ThreadStatus_old";
ALTER TYPE "ThreadStatus_new" RENAME TO "ThreadStatus";
DROP TYPE "public"."ThreadStatus_old";
ALTER TABLE "communication_threads" ALTER COLUMN "status" SET DEFAULT 'open';
COMMIT;

-- AlterEnum
ALTER TYPE "ThreadSubjectType" ADD VALUE 'weekly_report';

-- AlterEnum
BEGIN;
CREATE TYPE "UserStatus_new" AS ENUM ('pending_activation', 'active', 'deactivated', 'archived');
ALTER TABLE "public"."users" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "users" ALTER COLUMN "status" TYPE "UserStatus_new" USING ("status"::text::"UserStatus_new");
ALTER TYPE "UserStatus" RENAME TO "UserStatus_old";
ALTER TYPE "UserStatus_new" RENAME TO "UserStatus";
DROP TYPE "public"."UserStatus_old";
ALTER TABLE "users" ALTER COLUMN "status" SET DEFAULT 'pending_activation';
COMMIT;

-- DropIndex
DROP INDEX "uq_academic_term_year_semester";

-- DropIndex
DROP INDEX "companies_employer_user_id_key";

-- DropIndex
DROP INDEX "idx_programs_institution_id";

-- DropIndex
DROP INDEX "programs_abbreviation_key";

-- AlterTable
ALTER TABLE "academic_terms" ADD COLUMN     "institution_id" BIGINT NOT NULL;

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "institution_id" BIGINT NOT NULL;

-- AlterTable
ALTER TABLE "notifications" DROP COLUMN "email_attempts",
DROP COLUMN "email_lease_expires_at",
DROP COLUMN "email_next_attempt_at",
DROP COLUMN "email_sent_at",
DROP COLUMN "email_status",
DROP COLUMN "last_email_error";

-- AlterTable
ALTER TABLE "staff_profiles" ALTER COLUMN "employee_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "student_profiles" DROP COLUMN "preferred_work_arrangement";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "institution_id" BIGINT;

-- DropEnum
DROP TYPE "EmailStatus";

-- CreateTable
CREATE TABLE "jobs" (
    "id" BIGSERIAL NOT NULL,
    "job_type" "JobType" NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'pending',
    "idempotency_key" VARCHAR(160),
    "subject_type" VARCHAR(40) NOT NULL,
    "subject_id" BIGINT NOT NULL,
    "subject_slug" VARCHAR(160),
    "payload" JSONB,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(6),
    "lease_expires_at" TIMESTAMPTZ(6),
    "last_error" TEXT,
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "jobs_idempotency_key_key" ON "jobs"("idempotency_key");

-- CreateIndex
CREATE INDEX "jobs_type_status_next_attempt_idx" ON "jobs"("job_type", "status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "jobs_status_lease_idx" ON "jobs"("status", "lease_expires_at");

-- CreateIndex
CREATE INDEX "jobs_subject_type_subject_id_idx" ON "jobs"("subject_type", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_institution_academic_term_year_semester" ON "academic_terms"("institution_id", "academic_year", "semester");

-- CreateIndex
CREATE INDEX "idx_companies_employer_user_id" ON "companies"("employer_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_company_employer_per_institution" ON "companies"("institution_id", "employer_user_id");

-- CreateIndex
CREATE INDEX "idx_offers_application_id" ON "offers"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_program_abbreviation_per_institution" ON "programs"("institution_id", "abbreviation");

-- CreateIndex
CREATE INDEX "idx_users_institution_id" ON "users"("institution_id");

-- AddForeignKey
ALTER TABLE "academic_terms" ADD CONSTRAINT "academic_terms_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- ============================================================================
-- PostgreSQL-only constraints (catalyst.dbml header) — hand-written;
-- Prisma schema cannot express partial/exclusion indexes.
-- Follows the pattern of 20261210120000_finalized_catalyst_schema.
-- Indexes whose definitions changed in this delta are DROP+CREATE so
-- databases that already carry the previous definitions (created by
-- 20261210120000_finalized_catalyst_schema) converge to the DBML header;
-- unchanged indexes keep the IF NOT EXISTS re-run guard.
-- ============================================================================

-- Required for the time_records exclusion constraint below.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. One ongoing placement per student, across BOTH pathways.
--    'inactive' (Paused) still blocks: reactivation must go through the
--    same single-ongoing-placement guard.
DROP INDEX IF EXISTS uq_one_ongoing_placement;
CREATE UNIQUE INDEX uq_one_ongoing_placement ON placements(student_id)
  WHERE status IN ('pending_requirements', 'pending_deployment', 'active', 'inactive', 'pending_completion_review');

-- 2. One ongoing application per student+posting (re-application allowed
--    after terminal states). 'offer_declined' is a resting state (the
--    application stays re-offerable), so it still blocks a fresh
--    application; 'expired' likewise remains guarded.
DROP INDEX IF EXISTS uq_one_ongoing_application;
CREATE UNIQUE INDEX uq_one_ongoing_application ON applications(student_id, posting_id)
  WHERE status IN ('submitted', 'under_review', 'shortlisted', 'offered', 'offer_declined', 'expired');

-- 3. One ongoing external placement request per student.
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_ongoing_external ON external_placement_requests(student_id)
  WHERE status IN ('draft', 'submitted', 'under_review', 'needs_revision', 'approved');

-- 4. One live offer per application.
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_live_offer ON offers(application_id)
  WHERE status = 'pending';

-- 5. No duplicate ACTIVE adviser assignment with the same scope.
--    NULLS NOT DISTINCT: NULL scope fields all mean "open scope", so two
--    rows differing only by NULL placement must collide (PostgreSQL 15+).
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_adviser_assignment
  ON adviser_assignments(adviser_id, term_id, program_id, year_level, section_id) NULLS NOT DISTINCT
  WHERE status = 'active';

-- 6. At most one active Admin per institution (previously global per role).
DROP INDEX IF EXISTS uq_one_active_admin;
CREATE UNIQUE INDEX uq_one_active_admin ON users(institution_id, role)
  WHERE role = 'admin' AND status = 'active';

-- 7. At most one active academic term per institution (activation closes
--    the predecessor in the same transaction).
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_term ON academic_terms(institution_id)
  WHERE status = 'active';

-- 8. At most one current version per requirement scope.
--    NULLS NOT DISTINCT: NULL scope fields mean "open scope".
CREATE UNIQUE INDEX IF NOT EXISTS uq_current_requirement
  ON requirements(name, scope_term_id, scope_program_id, scope_year_level, scope_section_id, stage) NULLS NOT DISTINCT
  WHERE is_current AND status = 'active';

-- 9. No overlapping APPROVED time records for a student (requires
--    btree_gist above). ALTER TABLE ... ADD CONSTRAINT has no IF NOT
--    EXISTS form, so guard it with a DO block checking pg_constraint
--    (unchanged from 20261210120000_finalized_catalyst_schema; this
--    block is a no-op where that constraint already exists).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'no_overlap_approved'
      AND conrelid = 'public.time_records'::regclass
  ) THEN
    ALTER TABLE time_records ADD CONSTRAINT no_overlap_approved
      EXCLUDE USING gist (student_id WITH =, tstzrange(time_in, time_out) WITH &&)
      WHERE (status = 'approved');
  END IF;
END $$;
