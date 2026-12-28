-- CreateEnum
CREATE TYPE "RequirementSubmissionMode" AS ENUM ('physical', 'digital', 'both', 'either');

-- CreateEnum
CREATE TYPE "PlacementHoldSource" AS ENUM ('school', 'company');

-- CreateEnum
CREATE TYPE "PlacementHoldStatus" AS ENUM ('active', 'released');

-- CreateEnum
CREATE TYPE "OvertimeAuthorizationStatus" AS ENUM ('pending', 'approved', 'denied');

-- AlterTable
ALTER TABLE "placements" ADD COLUMN     "credit_released_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "requirements" ADD COLUMN     "submission_mode" "RequirementSubmissionMode" NOT NULL DEFAULT 'digital';

-- AlterTable
ALTER TABLE "document_submissions" ADD COLUMN     "physical_received_at" TIMESTAMPTZ(6),
ADD COLUMN     "physical_received_by_id" BIGINT,
ADD COLUMN     "physical_received_note" TEXT;

-- AlterTable
ALTER TABLE "weekly_reports" ADD COLUMN     "day_statuses" JSONB;

-- CreateTable
CREATE TABLE "weekly_report_versions" (
    "id" BIGSERIAL NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "report_id" BIGINT NOT NULL,
    "revision" INTEGER NOT NULL,
    "file_id" BIGINT NOT NULL,
    "content_sha256" VARCHAR(64) NOT NULL,
    "summary" TEXT NOT NULL,
    "submitted_by_id" BIGINT NOT NULL,
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "weekly_report_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "placement_moa_coverages" (
    "id" BIGSERIAL NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "placement_id" BIGINT NOT NULL,
    "agreement_reference" VARCHAR(160),
    "document_id" BIGINT,
    "covered_program_id" BIGINT,
    "covered_workplace" VARCHAR(200),
    "covered_from" DATE NOT NULL,
    "covered_until" DATE,
    "notarized" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "verified_by_id" BIGINT NOT NULL,
    "verified_at" TIMESTAMPTZ(6) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "placement_moa_coverages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "placement_holds" (
    "id" BIGSERIAL NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "placement_id" BIGINT NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE,
    "source" "PlacementHoldSource" NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "PlacementHoldStatus" NOT NULL DEFAULT 'active',
    "created_by_id" BIGINT NOT NULL,
    "released_by_id" BIGINT,
    "released_at" TIMESTAMPTZ(6),
    "release_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "placement_holds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "overtime_authorizations" (
    "id" BIGSERIAL NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "placement_id" BIGINT NOT NULL,
    "student_id" BIGINT NOT NULL,
    "document_id" BIGINT NOT NULL,
    "covered_from" DATE NOT NULL,
    "covered_until" DATE,
    "max_minutes" INTEGER,
    "conditions" TEXT,
    "status" "OvertimeAuthorizationStatus" NOT NULL DEFAULT 'pending',
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by_id" BIGINT,
    "decided_at" TIMESTAMPTZ(6),
    "decision_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "overtime_authorizations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "weekly_report_versions_slug_key" ON "weekly_report_versions"("slug");

-- CreateIndex
CREATE INDEX "idx_weekly_report_versions_file_id" ON "weekly_report_versions"("file_id");

-- CreateIndex
CREATE INDEX "idx_weekly_report_versions_submitted_by_id" ON "weekly_report_versions"("submitted_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_weekly_report_version_revision" ON "weekly_report_versions"("report_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "placement_moa_coverages_slug_key" ON "placement_moa_coverages"("slug");

-- CreateIndex
CREATE INDEX "placement_moa_coverages_placement_id_covered_from_idx" ON "placement_moa_coverages"("placement_id", "covered_from");

-- CreateIndex
CREATE INDEX "idx_placement_moa_coverages_agreement_reference" ON "placement_moa_coverages"("agreement_reference");

-- CreateIndex
CREATE INDEX "idx_placement_moa_coverages_verified_by_id" ON "placement_moa_coverages"("verified_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "placement_holds_slug_key" ON "placement_holds"("slug");

-- CreateIndex
CREATE INDEX "placement_holds_placement_id_status_idx" ON "placement_holds"("placement_id", "status");

-- CreateIndex
CREATE INDEX "placement_holds_starts_on_ends_on_idx" ON "placement_holds"("starts_on", "ends_on");

-- CreateIndex
CREATE INDEX "idx_placement_holds_created_by_id" ON "placement_holds"("created_by_id");

-- CreateIndex
CREATE INDEX "idx_placement_holds_released_by_id" ON "placement_holds"("released_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "overtime_authorizations_slug_key" ON "overtime_authorizations"("slug");

-- CreateIndex
CREATE INDEX "overtime_authorizations_placement_id_status_idx" ON "overtime_authorizations"("placement_id", "status");

-- CreateIndex
CREATE INDEX "idx_overtime_authorizations_student_id" ON "overtime_authorizations"("student_id");

-- CreateIndex
CREATE INDEX "idx_overtime_authorizations_document_id" ON "overtime_authorizations"("document_id");

-- CreateIndex
CREATE INDEX "idx_overtime_authorizations_decided_by_id" ON "overtime_authorizations"("decided_by_id");

-- CreateIndex
CREATE INDEX "idx_document_submissions_physical_received_by_id" ON "document_submissions"("physical_received_by_id");

-- AddForeignKey
ALTER TABLE "document_submissions" ADD CONSTRAINT "document_submissions_physical_received_by_id_fkey" FOREIGN KEY ("physical_received_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "weekly_report_versions" ADD CONSTRAINT "weekly_report_versions_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "weekly_reports"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "weekly_report_versions" ADD CONSTRAINT "weekly_report_versions_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "weekly_report_versions" ADD CONSTRAINT "weekly_report_versions_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "placement_moa_coverages" ADD CONSTRAINT "placement_moa_coverages_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "placement_holds" ADD CONSTRAINT "placement_holds_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "overtime_authorizations" ADD CONSTRAINT "overtime_authorizations_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

