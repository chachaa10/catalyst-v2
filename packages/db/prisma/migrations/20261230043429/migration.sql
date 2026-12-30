-- DropForeignKey
ALTER TABLE "company_branches" DROP CONSTRAINT "company_branches_company_id_fkey";

-- DropForeignKey
ALTER TABLE "company_duplicate_reviews" DROP CONSTRAINT "company_duplicate_reviews_candidate_company_id_fkey";

-- DropForeignKey
ALTER TABLE "company_duplicate_reviews" DROP CONSTRAINT "company_duplicate_reviews_company_id_fkey";

-- DropForeignKey
ALTER TABLE "company_duplicate_reviews" DROP CONSTRAINT "company_duplicate_reviews_reference_fkey";

-- DropForeignKey
ALTER TABLE "company_duplicate_reviews" DROP CONSTRAINT "company_duplicate_reviews_resolved_by_id_fkey";

-- DropForeignKey
ALTER TABLE "evidence_obligations" DROP CONSTRAINT "evidence_obligations_company_id_fkey";

-- DropForeignKey
ALTER TABLE "evidence_obligations" DROP CONSTRAINT "evidence_obligations_rule_id_fkey";

-- DropForeignKey
ALTER TABLE "evidence_versions" DROP CONSTRAINT "evidence_versions_obligation_id_fkey";

-- DropForeignKey
ALTER TABLE "evidence_versions" DROP CONSTRAINT "evidence_versions_reference_fkey";

-- DropForeignKey
ALTER TABLE "evidence_versions" DROP CONSTRAINT "evidence_versions_rule_id_fkey";

-- DropForeignKey
ALTER TABLE "proposal_reviews" DROP CONSTRAINT "proposal_reviews_auditor_id_fkey";

-- DropForeignKey
ALTER TABLE "proposal_reviews" DROP CONSTRAINT "proposal_reviews_reference_revision_fkey";

-- DropForeignKey
ALTER TABLE "registration_desks" DROP CONSTRAINT "registration_desks_applicant_id_fkey";

-- DropForeignKey
ALTER TABLE "registration_versions" DROP CONSTRAINT "registration_versions_company_id_fkey";

-- DropForeignKey
ALTER TABLE "registration_versions" DROP CONSTRAINT "registration_versions_reference_fkey";

-- DropIndex
DROP INDEX "idx_applications_posting_id_read_at";

-- AlterTable
ALTER TABLE "files" ALTER COLUMN "retention_expires_at" SET DEFAULT (CURRENT_TIMESTAMP + INTERVAL '365 days');

-- RenameForeignKey
ALTER TABLE "program_cohort_settings" RENAME CONSTRAINT "ProgramCohortSettings_created_by_id_fkey" TO "program_cohort_settings_created_by_id_fkey";

-- RenameForeignKey
ALTER TABLE "program_cohort_settings" RENAME CONSTRAINT "ProgramCohortSettings_locked_by_id_fkey" TO "program_cohort_settings_locked_by_id_fkey";

-- RenameForeignKey
ALTER TABLE "program_cohort_settings" RENAME CONSTRAINT "ProgramCohortSettings_override_by_id_fkey" TO "program_cohort_settings_override_by_id_fkey";

-- RenameForeignKey
ALTER TABLE "program_cohort_settings" RENAME CONSTRAINT "ProgramCohortSettings_program_id_fkey" TO "program_cohort_settings_program_id_fkey";

-- RenameForeignKey
ALTER TABLE "program_cohort_settings" RENAME CONSTRAINT "ProgramCohortSettings_term_id_fkey" TO "program_cohort_settings_term_id_fkey";

-- RenameForeignKey
ALTER TABLE "program_cohort_settings" RENAME CONSTRAINT "ProgramCohortSettings_updated_by_id_fkey" TO "program_cohort_settings_updated_by_id_fkey";

-- AddForeignKey
ALTER TABLE "evidence_obligations" ADD CONSTRAINT "evidence_obligations_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "evidence_obligations" ADD CONSTRAINT "evidence_obligations_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "evidence_rules"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
