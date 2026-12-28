BEGIN;

CREATE TYPE "MoaProposalKind" AS ENUM ('revision', 'company_terms');

CREATE TYPE "MoaProposalStatus" AS ENUM ('submitted', 'approved', 'rejected');

ALTER TABLE "document_submissions" ADD COLUMN "requirement_template_id" BIGINT;

ALTER TABLE "requirement_templates" ADD COLUMN     "variant" VARCHAR(40);

CREATE TABLE "moa_shared_agreements" (
    "id" BIGSERIAL NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "company_id" BIGINT NOT NULL,
    "agreement_reference" VARCHAR(160),
    "document_id" BIGINT,
    "covered_program_id" BIGINT,
    "covered_workplace" VARCHAR(200),
    "covered_from" DATE NOT NULL,
    "covered_until" DATE,
    "notarized" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moa_shared_agreements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "placement_moa_proposals" (
    "id" BIGSERIAL NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "placement_id" BIGINT NOT NULL,
    "student_id" BIGINT NOT NULL,
    "kind" "MoaProposalKind" NOT NULL,
    "agreement_reference" VARCHAR(160),
    "document_id" BIGINT,
    "terms" TEXT NOT NULL,
    "status" "MoaProposalStatus" NOT NULL DEFAULT 'submitted',
    "reviewed_by_id" BIGINT,
    "review_reason" TEXT,
    "reviewed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "placement_moa_proposals_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "placement_ledgers" (
    "id" BIGSERIAL NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "placement_id" BIGINT NOT NULL,
    "private_details" JSONB,
    "department_periods" JSONB NOT NULL DEFAULT '[]',
    "updated_by_id" BIGINT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "placement_ledgers_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "weekly_report_versions"
    ADD COLUMN "requirement_template_id" BIGINT,
    ADD COLUMN "day_statuses" JSONB,
    ADD COLUMN "structured_snapshot" JSONB;

ALTER TABLE "placement_moa_coverages"
    ADD COLUMN "company_id" BIGINT,
    ADD COLUMN "shared_agreement_id" BIGINT,
    ADD COLUMN "proposal_id" BIGINT;

UPDATE "placement_moa_coverages" AS coverage
SET "company_id" = placement."company_id"
FROM "placements" AS placement
WHERE placement."id" = coverage."placement_id";

ALTER TABLE "placement_moa_coverages" ALTER COLUMN "company_id" SET NOT NULL;

ALTER TABLE "placement_holds" ADD COLUMN "idempotency_key" VARCHAR(120);

ALTER TABLE "overtime_authorizations" ADD COLUMN "idempotency_key" VARCHAR(120);

CREATE UNIQUE INDEX "moa_shared_agreements_slug_key" ON "moa_shared_agreements"("slug");

CREATE INDEX "idx_moa_shared_agreements_company_id" ON "moa_shared_agreements"("company_id");

CREATE INDEX "idx_moa_shared_agreements_document_id" ON "moa_shared_agreements"("document_id");

CREATE INDEX "idx_moa_shared_agreements_covered_program_id" ON "moa_shared_agreements"("covered_program_id");

CREATE UNIQUE INDEX "placement_moa_proposals_slug_key" ON "placement_moa_proposals"("slug");

CREATE INDEX "idx_placement_moa_proposals_placement_id" ON "placement_moa_proposals"("placement_id");

CREATE INDEX "idx_placement_moa_proposals_student_id" ON "placement_moa_proposals"("student_id");

CREATE INDEX "idx_placement_moa_proposals_document_id" ON "placement_moa_proposals"("document_id");

CREATE INDEX "idx_placement_moa_proposals_reviewed_by_id" ON "placement_moa_proposals"("reviewed_by_id");

CREATE UNIQUE INDEX "placement_ledgers_slug_key" ON "placement_ledgers"("slug");

CREATE UNIQUE INDEX "placement_ledgers_placement_id_key" ON "placement_ledgers"("placement_id");

CREATE INDEX "idx_placement_ledgers_updated_by_id" ON "placement_ledgers"("updated_by_id");

CREATE INDEX "idx_weekly_report_versions_requirement_template_id" ON "weekly_report_versions"("requirement_template_id");

CREATE INDEX "idx_placement_moa_coverages_company_id" ON "placement_moa_coverages"("company_id");

CREATE INDEX "idx_placement_moa_coverages_shared_agreement_id" ON "placement_moa_coverages"("shared_agreement_id");

CREATE INDEX "idx_placement_moa_coverages_proposal_id" ON "placement_moa_coverages"("proposal_id");

CREATE INDEX "idx_placement_moa_coverages_document_id" ON "placement_moa_coverages"("document_id");

CREATE INDEX "idx_placement_moa_coverages_covered_program_id" ON "placement_moa_coverages"("covered_program_id");

CREATE UNIQUE INDEX "placement_holds_idempotency_key_key" ON "placement_holds"("idempotency_key");

CREATE UNIQUE INDEX "overtime_authorizations_idempotency_key_key" ON "overtime_authorizations"("idempotency_key");

CREATE INDEX "idx_document_submissions_requirement_template_id" ON "document_submissions"("requirement_template_id");

ALTER TABLE "document_submissions" ADD CONSTRAINT "document_submissions_requirement_template_id_fkey" FOREIGN KEY ("requirement_template_id") REFERENCES "requirement_templates"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "moa_shared_agreements" ADD CONSTRAINT "moa_shared_agreements_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "moa_shared_agreements" ADD CONSTRAINT "moa_shared_agreements_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "moa_shared_agreements" ADD CONSTRAINT "moa_shared_agreements_covered_program_id_fkey" FOREIGN KEY ("covered_program_id") REFERENCES "programs"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "placement_moa_proposals" ADD CONSTRAINT "placement_moa_proposals_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "placement_moa_proposals" ADD CONSTRAINT "placement_moa_proposals_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "placement_moa_proposals" ADD CONSTRAINT "placement_moa_proposals_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "placement_moa_proposals" ADD CONSTRAINT "placement_moa_proposals_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "placement_ledgers" ADD CONSTRAINT "placement_ledgers_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "placement_ledgers" ADD CONSTRAINT "placement_ledgers_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "weekly_report_versions" ADD CONSTRAINT "weekly_report_versions_requirement_template_id_fkey" FOREIGN KEY ("requirement_template_id") REFERENCES "requirement_templates"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "placement_moa_coverages" ADD CONSTRAINT "placement_moa_coverages_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "placement_moa_coverages" ADD CONSTRAINT "placement_moa_coverages_shared_agreement_id_fkey" FOREIGN KEY ("shared_agreement_id") REFERENCES "moa_shared_agreements"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "placement_moa_coverages" ADD CONSTRAINT "placement_moa_coverages_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "placement_moa_proposals"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "placement_moa_coverages" ADD CONSTRAINT "placement_moa_coverages_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "placement_moa_coverages" ADD CONSTRAINT "placement_moa_coverages_covered_program_id_fkey" FOREIGN KEY ("covered_program_id") REFERENCES "programs"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "placement_moa_coverages" ADD CONSTRAINT "placement_moa_coverages_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "placement_holds" ADD CONSTRAINT "placement_holds_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "placement_holds" ADD CONSTRAINT "placement_holds_released_by_id_fkey" FOREIGN KEY ("released_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "overtime_authorizations" ADD CONSTRAINT "overtime_authorizations_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "overtime_authorizations" ADD CONSTRAINT "overtime_authorizations_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "overtime_authorizations" ADD CONSTRAINT "overtime_authorizations_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "placement_moa_coverages" ADD CONSTRAINT "chk_placement_moa_coverages_date_order" CHECK ("covered_until" IS NULL OR "covered_until" >= "covered_from");

ALTER TABLE "placement_holds" ADD CONSTRAINT "chk_placement_holds_date_order" CHECK ("ends_on" IS NULL OR "ends_on" >= "starts_on");

ALTER TABLE "overtime_authorizations" ADD CONSTRAINT "chk_overtime_authorizations_date_order" CHECK ("covered_until" IS NULL OR "covered_until" >= "covered_from");

ALTER TABLE "overtime_authorizations" ADD CONSTRAINT "chk_overtime_authorizations_max_minutes_positive" CHECK ("max_minutes" IS NULL OR "max_minutes" > 0);

COMMIT;
