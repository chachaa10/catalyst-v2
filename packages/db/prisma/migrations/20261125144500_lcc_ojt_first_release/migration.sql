BEGIN;

-- CreateEnum
CREATE TYPE "PlacementClearanceStatus" AS ENUM ('pending', 'cleared', 'cancelled');

-- CreateEnum
CREATE TYPE "PlacementClearanceDecision" AS ENUM ('in_review', 'returned', 'cleared');

-- CreateEnum
CREATE TYPE "ClearanceDocumentKind" AS ENUM ('company_acceptance', 'memorandum_of_agreement', 'statement_of_co_responsibility');

-- CreateEnum
CREATE TYPE "OjtTemplateKind" AS ENUM ('endorsement_letter', 'company_acceptance', 'statement_of_co_responsibility', 'memorandum_of_agreement', 'apprentice_ledger', 'weekly_accomplishment_report', 'performance_evaluation_form');

-- CreateEnum
CREATE TYPE "WarSubmissionStatus" AS ENUM ('in_review', 'returned', 'recorded');

-- CreateEnum
CREATE TYPE "NarrativeSubmissionStatus" AS ENUM ('in_review', 'returned', 'accepted');

-- CreateEnum
CREATE TYPE "RecruitmentReviewKind" AS ENUM ('company_registration', 'representative_authority');

-- CreateEnum
CREATE TYPE "RecruitmentSubmissionStatus" AS ENUM ('in_review', 'returned', 'approved', 'rejected');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DocumentType" ADD VALUE 'endorsement_letter';
ALTER TYPE "DocumentType" ADD VALUE 'company_acceptance';
ALTER TYPE "DocumentType" ADD VALUE 'statement_of_co_responsibility';
ALTER TYPE "DocumentType" ADD VALUE 'ojt_template';
ALTER TYPE "DocumentType" ADD VALUE 'narrative_report';
ALTER TYPE "DocumentType" ADD VALUE 'representative_authority';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DataSubjectRequestType" ADD VALUE 'objection';
ALTER TYPE "DataSubjectRequestType" ADD VALUE 'blocking';
ALTER TYPE "DataSubjectRequestType" ADD VALUE 'portability';
ALTER TYPE "DataSubjectRequestType" ADD VALUE 'complaint';

-- AlterTable
ALTER TABLE "program" ADD COLUMN     "ojtCourseId" TEXT,
ADD COLUMN     "ojtTargetMinutes" INTEGER;

-- AlterTable
ALTER TABLE "application" ADD COLUMN     "consentWithdrawnAt" TIMESTAMP(3),
ADD COLUMN     "endorsementDocumentId" TEXT,
ADD COLUMN     "firstUsefulResponseAt" TIMESTAMP(3),
ADD COLUMN     "nextStepAt" TIMESTAMP(3),
ADD COLUMN     "nextStepNote" TEXT;

-- AlterTable
ALTER TABLE "company" ADD COLUMN     "registrationNumber" TEXT;

-- AlterTable
ALTER TABLE "placement" ADD COLUMN     "clearanceId" TEXT,
ALTER COLUMN "applicationId" DROP NOT NULL,
ALTER COLUMN "companyId" DROP NOT NULL,
ALTER COLUMN "courseMinutes" DROP NOT NULL;

-- AlterTable
ALTER TABLE "data_subject_request" ADD COLUMN     "requesterEmail" TEXT,
ALTER COLUMN "profileId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "placement_clearance" (
    "id" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "adviserId" TEXT NOT NULL,
    "applicationId" TEXT,
    "companyId" TEXT,
    "outsideCompanyName" TEXT,
    "outsideCompanyAddress" TEXT,
    "status" "PlacementClearanceStatus" NOT NULL DEFAULT 'pending',
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "placement_clearance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clearance_submission" (
    "id" TEXT NOT NULL,
    "clearanceId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "submittedById" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "PlacementClearanceDecision" NOT NULL DEFAULT 'in_review',
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "returnReason" TEXT,

    CONSTRAINT "clearance_submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clearance_evidence" (
    "submissionId" TEXT NOT NULL,
    "kind" "ClearanceDocumentKind" NOT NULL,
    "documentId" TEXT NOT NULL,

    CONSTRAINT "clearance_evidence_pkey" PRIMARY KEY ("submissionId","kind")
);

-- CreateTable
CREATE TABLE "ojt_template" (
    "id" TEXT NOT NULL,
    "sectionCourseId" TEXT NOT NULL,
    "kind" "OjtTemplateKind" NOT NULL,
    "version" INTEGER NOT NULL,
    "documentId" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "publishedById" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retiredAt" TIMESTAMP(3),

    CONSTRAINT "ojt_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_entry" (
    "id" TEXT NOT NULL,
    "placementId" TEXT NOT NULL,
    "entryDate" DATE NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "journal_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weekly_accomplishment_report" (
    "id" TEXT NOT NULL,
    "placementId" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "weekEnd" DATE NOT NULL,
    "weekNumber" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weekly_accomplishment_report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "war_draft" (
    "reportId" TEXT NOT NULL,
    "department" TEXT,
    "supervisorName" TEXT,
    "supervisorContact" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "war_draft_pkey" PRIMARY KEY ("reportId")
);

-- CreateTable
CREATE TABLE "war_draft_day" (
    "id" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "workDate" DATE NOT NULL,
    "accomplishments" TEXT NOT NULL,
    "netMinutes" INTEGER NOT NULL,

    CONSTRAINT "war_draft_day_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "war_draft_time_range" (
    "id" TEXT NOT NULL,
    "dayId" TEXT NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "endMinute" INTEGER NOT NULL,

    CONSTRAINT "war_draft_time_range_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "war_submission" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "documentId" TEXT NOT NULL,
    "contentSha256" CHAR(64) NOT NULL,
    "submittedById" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "WarSubmissionStatus" NOT NULL DEFAULT 'in_review',
    "recordedMinutes" INTEGER,
    "returnReason" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "war_submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "narrative_submission" (
    "id" TEXT NOT NULL,
    "placementId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "documentId" TEXT NOT NULL,
    "submittedById" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "NarrativeSubmissionStatus" NOT NULL DEFAULT 'in_review',
    "returnReason" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "recordedMinutes" INTEGER,
    "targetMinutes" INTEGER,

    CONSTRAINT "narrative_submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "terms_version" (
    "version" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "effectiveAt" TIMESTAMP(3) NOT NULL,
    "needsAcceptance" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "terms_version_pkey" PRIMARY KEY ("version")
);

-- CreateTable
CREATE TABLE "terms_acceptance" (
    "userId" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "terms_acceptance_pkey" PRIMARY KEY ("userId","version")
);

-- CreateTable
CREATE TABLE "recruitment_review_request" (
    "id" TEXT NOT NULL,
    "kind" "RecruitmentReviewKind" NOT NULL,
    "companyId" TEXT NOT NULL,
    "membershipId" TEXT,
    "auditorId" TEXT,
    "assignedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recruitment_review_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recruitment_submission" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "submittedById" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "companyName" TEXT,
    "registrationNumber" TEXT,
    "status" "RecruitmentSubmissionStatus" NOT NULL DEFAULT 'in_review',
    "decisionReason" TEXT,
    "decisionItem" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,

    CONSTRAINT "recruitment_submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recruitment_evidence" (
    "submissionId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,

    CONSTRAINT "recruitment_evidence_pkey" PRIMARY KEY ("submissionId","documentId")
);

-- CreateTable
CREATE TABLE "recruitment_review_conflict" (
    "requestId" TEXT NOT NULL,
    "auditorId" TEXT NOT NULL,
    "declaredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recruitment_review_conflict_pkey" PRIMARY KEY ("requestId","auditorId")
);

-- CreateIndex
CREATE UNIQUE INDEX "placement_clearance_applicationId_key" ON "placement_clearance"("applicationId");

-- CreateIndex
CREATE INDEX "placement_clearance_enrollmentId_status_idx" ON "placement_clearance"("enrollmentId", "status");

-- CreateIndex
CREATE INDEX "placement_clearance_adviserId_status_idx" ON "placement_clearance"("adviserId", "status");

-- CreateIndex
CREATE INDEX "placement_clearance_companyId_idx" ON "placement_clearance"("companyId");

-- CreateIndex
CREATE INDEX "clearance_submission_decision_submittedAt_idx" ON "clearance_submission"("decision", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "clearance_submission_clearanceId_revision_key" ON "clearance_submission"("clearanceId", "revision");

-- CreateIndex
CREATE INDEX "clearance_evidence_documentId_idx" ON "clearance_evidence"("documentId");

-- CreateIndex
CREATE INDEX "ojt_template_documentId_idx" ON "ojt_template"("documentId");

-- CreateIndex
CREATE UNIQUE INDEX "ojt_template_sectionCourseId_kind_version_key" ON "ojt_template"("sectionCourseId", "kind", "version");

-- CreateIndex
CREATE INDEX "journal_entry_placementId_entryDate_idx" ON "journal_entry"("placementId", "entryDate");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_accomplishment_report_placementId_weekStart_key" ON "weekly_accomplishment_report"("placementId", "weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_accomplishment_report_placementId_weekNumber_key" ON "weekly_accomplishment_report"("placementId", "weekNumber");

-- CreateIndex
CREATE UNIQUE INDEX "war_draft_day_draftId_workDate_key" ON "war_draft_day"("draftId", "workDate");

-- CreateIndex
CREATE UNIQUE INDEX "war_draft_time_range_dayId_startMinute_endMinute_key" ON "war_draft_time_range"("dayId", "startMinute", "endMinute");

-- CreateIndex
CREATE UNIQUE INDEX "war_submission_documentId_key" ON "war_submission"("documentId");

-- CreateIndex
CREATE INDEX "war_submission_status_submittedAt_idx" ON "war_submission"("status", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "war_submission_reportId_revision_key" ON "war_submission"("reportId", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "war_submission_reportId_contentSha256_key" ON "war_submission"("reportId", "contentSha256");

-- CreateIndex
CREATE UNIQUE INDEX "narrative_submission_documentId_key" ON "narrative_submission"("documentId");

-- CreateIndex
CREATE INDEX "narrative_submission_status_submittedAt_idx" ON "narrative_submission"("status", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "narrative_submission_placementId_revision_key" ON "narrative_submission"("placementId", "revision");

-- CreateIndex
CREATE INDEX "terms_version_effectiveAt_idx" ON "terms_version"("effectiveAt");

-- CreateIndex
CREATE INDEX "terms_acceptance_version_idx" ON "terms_acceptance"("version");

-- CreateIndex
CREATE INDEX "recruitment_review_request_auditorId_closedAt_createdAt_idx" ON "recruitment_review_request"("auditorId", "closedAt", "createdAt");

-- CreateIndex
CREATE INDEX "recruitment_review_request_companyId_kind_closedAt_idx" ON "recruitment_review_request"("companyId", "kind", "closedAt");

-- CreateIndex
CREATE INDEX "recruitment_review_request_membershipId_closedAt_idx" ON "recruitment_review_request"("membershipId", "closedAt");

-- CreateIndex
CREATE INDEX "recruitment_submission_status_submittedAt_idx" ON "recruitment_submission"("status", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "recruitment_submission_requestId_revision_key" ON "recruitment_submission"("requestId", "revision");

-- CreateIndex
CREATE INDEX "recruitment_evidence_documentId_idx" ON "recruitment_evidence"("documentId");

-- CreateIndex
CREATE UNIQUE INDEX "program_ojtCourseId_id_key" ON "program"("ojtCourseId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "practicum_course_id_programId_key" ON "practicum_course"("id", "programId");

-- CreateIndex
CREATE INDEX "application_endorsementDocumentId_idx" ON "application"("endorsementDocumentId");

-- CreateIndex
CREATE INDEX "application_response_queue_idx" ON "application"("status", "firstUsefulResponseAt", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "company_membership_id_companyId_key" ON "company_membership"("id", "companyId");

-- CreateIndex
CREATE UNIQUE INDEX "placement_clearanceId_key" ON "placement"("clearanceId");

-- AddForeignKey
ALTER TABLE "program" ADD CONSTRAINT "program_ojtCourseId_id_fkey" FOREIGN KEY ("ojtCourseId", "id") REFERENCES "practicum_course"("id", "programId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "application" ADD CONSTRAINT "application_endorsementDocumentId_fkey" FOREIGN KEY ("endorsementDocumentId") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_clearanceId_fkey" FOREIGN KEY ("clearanceId") REFERENCES "placement_clearance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_clearance" ADD CONSTRAINT "placement_clearance_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "course_enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_clearance" ADD CONSTRAINT "placement_clearance_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_clearance" ADD CONSTRAINT "placement_clearance_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clearance_submission" ADD CONSTRAINT "clearance_submission_clearanceId_fkey" FOREIGN KEY ("clearanceId") REFERENCES "placement_clearance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clearance_evidence" ADD CONSTRAINT "clearance_evidence_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "clearance_submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clearance_evidence" ADD CONSTRAINT "clearance_evidence_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ojt_template" ADD CONSTRAINT "ojt_template_sectionCourseId_fkey" FOREIGN KEY ("sectionCourseId") REFERENCES "section_course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ojt_template" ADD CONSTRAINT "ojt_template_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entry" ADD CONSTRAINT "journal_entry_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "placement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_accomplishment_report" ADD CONSTRAINT "weekly_accomplishment_report_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "placement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "war_draft" ADD CONSTRAINT "war_draft_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "weekly_accomplishment_report"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "war_draft_day" ADD CONSTRAINT "war_draft_day_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "war_draft"("reportId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "war_draft_time_range" ADD CONSTRAINT "war_draft_time_range_dayId_fkey" FOREIGN KEY ("dayId") REFERENCES "war_draft_day"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "war_submission" ADD CONSTRAINT "war_submission_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "weekly_accomplishment_report"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "war_submission" ADD CONSTRAINT "war_submission_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "narrative_submission" ADD CONSTRAINT "narrative_submission_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "placement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "narrative_submission" ADD CONSTRAINT "narrative_submission_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "terms_acceptance" ADD CONSTRAINT "terms_acceptance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "terms_acceptance" ADD CONSTRAINT "terms_acceptance_version_fkey" FOREIGN KEY ("version") REFERENCES "terms_version"("version") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recruitment_review_request" ADD CONSTRAINT "recruitment_review_request_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recruitment_review_request" ADD CONSTRAINT "recruitment_review_request_membershipId_companyId_fkey" FOREIGN KEY ("membershipId", "companyId") REFERENCES "company_membership"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recruitment_submission" ADD CONSTRAINT "recruitment_submission_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "recruitment_review_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recruitment_evidence" ADD CONSTRAINT "recruitment_evidence_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "recruitment_submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recruitment_evidence" ADD CONSTRAINT "recruitment_evidence_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recruitment_review_conflict" ADD CONSTRAINT "recruitment_review_conflict_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "recruitment_review_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "program" ADD CONSTRAINT "program_ojt_target_minutes_check"
    CHECK ("ojtTargetMinutes" > 0);

ALTER TABLE "application" ADD CONSTRAINT "application_consent_withdrawn_check"
    CHECK ("consentWithdrawnAt" >= "consentAt");

ALTER TABLE "application" ADD CONSTRAINT "application_next_step_check" CHECK (
    ("nextStepAt" IS NULL AND "nextStepNote" IS NULL)
    OR ("nextStepAt" IS NOT NULL AND NULLIF(BTRIM("nextStepNote"), '') IS NOT NULL)
);

ALTER TABLE "placement" ADD CONSTRAINT "placement_origin_check" CHECK (
    ("clearanceId" IS NULL AND "applicationId" IS NOT NULL AND "companyId" IS NOT NULL AND "courseMinutes" IS NOT NULL)
    OR ("clearanceId" IS NOT NULL AND "applicationId" IS NULL AND "courseMinutes" IS NULL)
);

ALTER TABLE "placement_clearance" ADD CONSTRAINT "placement_clearance_host_check" CHECK (
    "companyId" IS NOT NULL OR (
        "applicationId" IS NULL
        AND NULLIF(BTRIM("outsideCompanyName"), '') IS NOT NULL
        AND NULLIF(BTRIM("outsideCompanyAddress"), '') IS NOT NULL
    )
);

ALTER TABLE "placement_clearance" ADD CONSTRAINT "placement_clearance_cancellation_check"
    CHECK (("status" = 'cancelled') = ("cancelledAt" IS NOT NULL));

CREATE UNIQUE INDEX "placement_clearance_one_pending_key"
    ON "placement_clearance" ("enrollmentId") WHERE "status" = 'pending';

ALTER TABLE "clearance_submission" ADD CONSTRAINT "clearance_submission_decision_check" CHECK (
    "revision" > 0 AND (
        ("decision" = 'in_review' AND "decidedAt" IS NULL AND "decidedById" IS NULL AND "returnReason" IS NULL)
        OR (
            "decidedAt" IS NOT NULL AND "decidedById" IS NOT NULL AND (
                ("decision" = 'returned' AND NULLIF(BTRIM("returnReason"), '') IS NOT NULL)
                OR ("decision" = 'cleared' AND "returnReason" IS NULL)
            )
        )
    )
);

CREATE UNIQUE INDEX "clearance_submission_one_open_or_cleared_key"
    ON "clearance_submission" ("clearanceId") WHERE "decision" IN ('in_review', 'cleared');

ALTER TABLE "ojt_template" ADD CONSTRAINT "ojt_template_version_check"
    CHECK ("version" > 0 AND ("retiredAt" IS NULL OR "retiredAt" >= "publishedAt"));

CREATE UNIQUE INDEX "ojt_template_one_current_key"
    ON "ojt_template" ("sectionCourseId", "kind") WHERE "retiredAt" IS NULL;

ALTER TABLE "weekly_accomplishment_report" ADD CONSTRAINT "war_week_check"
    CHECK ("weekNumber" > 0 AND "weekEnd" - "weekStart" BETWEEN 0 AND 6);

ALTER TABLE "weekly_accomplishment_report" ADD CONSTRAINT "war_weeks_do_not_overlap"
    EXCLUDE USING gist ("placementId" WITH =, (daterange("weekStart", "weekEnd", '[]')) WITH &&);

ALTER TABLE "war_draft_day" ADD CONSTRAINT "war_draft_day_minutes_check"
    CHECK ("netMinutes" BETWEEN 0 AND 1440);

ALTER TABLE "war_draft_time_range" ADD CONSTRAINT "war_draft_time_range_check"
    CHECK ("startMinute" >= 0 AND "endMinute" <= 1440 AND "endMinute" > "startMinute");

ALTER TABLE "war_submission" ADD CONSTRAINT "war_submission_decision_check" CHECK (
    "revision" > 0 AND "contentSha256" ~ '^[0-9a-f]{64}$' AND (
        ("status" = 'in_review' AND "recordedMinutes" IS NULL AND "returnReason" IS NULL AND "decidedAt" IS NULL AND "decidedById" IS NULL)
        OR (
            "decidedAt" IS NOT NULL AND "decidedById" IS NOT NULL AND (
                ("status" = 'returned' AND "recordedMinutes" IS NULL AND NULLIF(BTRIM("returnReason"), '') IS NOT NULL)
                OR ("status" = 'recorded' AND "recordedMinutes" IS NOT NULL AND "recordedMinutes" >= 0 AND "returnReason" IS NULL)
            )
        )
    )
);

CREATE UNIQUE INDEX "war_submission_one_open_or_recorded_key"
    ON "war_submission" ("reportId") WHERE "status" IN ('in_review', 'recorded');

ALTER TABLE "narrative_submission" ADD CONSTRAINT "narrative_submission_decision_check" CHECK (
    "revision" > 0 AND (
        ("status" = 'in_review' AND "decidedAt" IS NULL AND "decidedById" IS NULL AND "returnReason" IS NULL AND "recordedMinutes" IS NULL AND "targetMinutes" IS NULL)
        OR (
            "decidedAt" IS NOT NULL AND "decidedById" IS NOT NULL AND (
                ("status" = 'returned' AND NULLIF(BTRIM("returnReason"), '') IS NOT NULL AND "recordedMinutes" IS NULL AND "targetMinutes" IS NULL)
                OR (
                    "status" = 'accepted' AND "returnReason" IS NULL
                    AND "recordedMinutes" IS NOT NULL AND "targetMinutes" IS NOT NULL
                    AND "targetMinutes" > 0 AND "recordedMinutes" >= "targetMinutes"
                )
            )
        )
    )
);

CREATE UNIQUE INDEX "narrative_submission_one_open_or_accepted_key"
    ON "narrative_submission" ("placementId") WHERE "status" IN ('in_review', 'accepted');

ALTER TABLE "recruitment_review_request" ADD CONSTRAINT "recruitment_review_request_subject_check" CHECK (
    ("kind" = 'representative_authority') = ("membershipId" IS NOT NULL)
);

ALTER TABLE "recruitment_review_request" ADD CONSTRAINT "recruitment_review_request_assignment_check"
    CHECK (("auditorId" IS NULL) = ("assignedAt" IS NULL));

CREATE UNIQUE INDEX "recruitment_registration_one_open_key"
    ON "recruitment_review_request" ("companyId") WHERE "closedAt" IS NULL AND "kind" = 'company_registration';

CREATE UNIQUE INDEX "recruitment_representative_one_open_key"
    ON "recruitment_review_request" ("membershipId") WHERE "closedAt" IS NULL AND "kind" = 'representative_authority';

ALTER TABLE "recruitment_submission" ADD CONSTRAINT "recruitment_submission_decision_check" CHECK (
    "revision" > 0 AND (
        ("status" = 'in_review' AND "decidedAt" IS NULL AND "decidedById" IS NULL AND "decisionReason" IS NULL AND "decisionItem" IS NULL)
        OR (
            "status" <> 'in_review' AND "decidedAt" IS NOT NULL AND "decidedById" IS NOT NULL
            AND NULLIF(BTRIM("decisionReason"), '') IS NOT NULL
            AND ("status" = 'approved' OR NULLIF(BTRIM("decisionItem"), '') IS NOT NULL)
        )
    )
);

CREATE UNIQUE INDEX "recruitment_submission_one_open_or_final_key"
    ON "recruitment_submission" ("requestId") WHERE "status" IN ('in_review', 'approved', 'rejected');

ALTER TABLE "data_subject_request" ADD CONSTRAINT "data_subject_request_requester_check"
    CHECK ("profileId" IS NOT NULL OR NULLIF(BTRIM("requesterEmail"), '') IS NOT NULL);

ALTER TABLE "terms_version" ADD CONSTRAINT "terms_version_date_check"
    CHECK ("effectiveAt" >= "publishedAt");

COMMIT;
