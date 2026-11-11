-- CreateEnum
CREATE TYPE "TermState" AS ENUM ('planned', 'active', 'closed');

-- CreateEnum
CREATE TYPE "EnrollmentStatus" AS ENUM ('active', 'completed', 'withdrawn');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('submitted', 'under_review', 'shortlisted', 'interview', 'offered', 'accepted', 'rejected', 'withdrawn');

-- CreateEnum
CREATE TYPE "InterviewMode" AS ENUM ('onsite', 'phone', 'video');

-- CreateEnum
CREATE TYPE "OfferStatus" AS ENUM ('open', 'accepted', 'declined', 'expired', 'withdrawn');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('resume', 'cover_letter', 'business_license', 'registration', 'moa', 'weekly_report', 'completion_form', 'other');

-- CreateEnum
CREATE TYPE "ScanStatus" AS ENUM ('pending', 'clean', 'infected', 'failed');

-- CreateEnum
CREATE TYPE "RoleAssignmentStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "WorkMode" AS ENUM ('onsite', 'remote', 'hybrid');

-- CreateEnum
CREATE TYPE "PostingStatus" AS ENUM ('draft', 'published', 'closed');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('email');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('pending', 'sent', 'failed');

-- CreateEnum
CREATE TYPE "CompanyStatus" AS ENUM ('pending', 'approved', 'rejected', 'suspended');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('pending', 'active', 'revoked');

-- CreateEnum
CREATE TYPE "CompanyDocumentType" AS ENUM ('business_license', 'registration', 'other');

-- CreateEnum
CREATE TYPE "CompanyDocumentStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "MOAStatus" AS ENUM ('pending', 'active', 'expired', 'rejected');

-- CreateEnum
CREATE TYPE "OutboxStatus" AS ENUM ('pending', 'processing', 'sent', 'failed');

-- CreateEnum
CREATE TYPE "PlacementStatus" AS ENUM ('active', 'completed', 'ended');

-- CreateEnum
CREATE TYPE "TimeEntryStatus" AS ENUM ('draft', 'pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "WeeklyReportStatus" AS ENUM ('submitted', 'approved', 'rejected', 'superseded');

-- CreateEnum
CREATE TYPE "EvaluationRole" AS ENUM ('employer', 'adviser');

-- CreateEnum
CREATE TYPE "EvaluationStatus" AS ENUM ('draft', 'submitted', 'reopened');

-- CreateEnum
CREATE TYPE "EvaluationCriterion" AS ENUM ('punctuality', 'quality', 'communication', 'teamwork', 'professionalism');

-- CreateEnum
CREATE TYPE "CompletionStatus" AS ENUM ('pending', 'employer_confirmed', 'completed');

-- CreateEnum
CREATE TYPE "DataSubjectRequestType" AS ENUM ('access', 'correction', 'deletion');

-- CreateEnum
CREATE TYPE "DataSubjectRequestStatus" AS ENUM ('submitted', 'under_review', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('draft', 'submitted', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "AccreditationStatus" AS ENUM ('pending', 'active', 'expired');

-- AlterEnum
ALTER TYPE "RoleScope" ADD VALUE 'SECTION';

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "user_role_assignment" ADD COLUMN     "status" "RoleAssignmentStatus" NOT NULL DEFAULT 'ACTIVE';

-- CreateTable
CREATE TABLE "institution" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timeZone" TEXT NOT NULL DEFAULT 'Asia/Manila',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "institution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "program" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "program_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practicum_course" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "defaultMinutes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "practicum_course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "term" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "state" "TermState" NOT NULL DEFAULT 'planned',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "term_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "section" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "section_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "section_course" (
    "id" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "practicumCourseId" TEXT NOT NULL,
    "adviserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "section_course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_enrollment" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "sectionCourseId" TEXT NOT NULL,
    "status" "EnrollmentStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_enrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application" (
    "id" TEXT NOT NULL,
    "postingId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'submitted',
    "resumeDocumentId" TEXT NOT NULL,
    "coverLetterDocumentId" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "withdrawnAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interview" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "mode" "InterviewMode" NOT NULL,
    "location" TEXT,
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offer" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "status" "OfferStatus" NOT NULL DEFAULT 'open',
    "responseDeadline" TIMESTAMP(3) NOT NULL,
    "extensionCount" INTEGER NOT NULL DEFAULT 0,
    "extendedAt" TIMESTAMP(3),
    "respondedAt" TIMESTAMP(3),
    "withdrawReason" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "offer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "archive_record" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "archive_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "type" "DocumentType" NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "scanStatus" "ScanStatus" NOT NULL DEFAULT 'pending',
    "scanResult" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permission" (
    "id" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permission" (
    "id" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "permissionId" TEXT NOT NULL,
    "allowed" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "posting" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "slots" INTEGER NOT NULL,
    "filledSlots" INTEGER NOT NULL DEFAULT 0,
    "conditions" TEXT,
    "location" TEXT NOT NULL,
    "workMode" "WorkMode" NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "applicationDeadline" TIMESTAMP(3) NOT NULL,
    "status" "PostingStatus" NOT NULL DEFAULT 'draft',
    "publishedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "closeReason" TEXT,
    "searchVector" tsvector,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "posting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'email',
    "template" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'pending',
    "sentAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT,
    "industry" TEXT NOT NULL,
    "website" TEXT,
    "description" TEXT,
    "status" "CompanyStatus" NOT NULL DEFAULT 'pending',
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "suspendedAt" TIMESTAMP(3),
    "suspendedById" TEXT,
    "suspensionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_membership" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'pending',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_document" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "type" "CompanyDocumentType" NOT NULL,
    "status" "CompanyDocumentStatus" NOT NULL DEFAULT 'pending',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moa" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "MOAStatus" NOT NULL DEFAULT 'pending',
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "moa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_event" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "OutboxStatus" NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastError" TEXT,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "placement" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "sectionCourseId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "adviserId" TEXT NOT NULL,
    "supervisorName" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "courseMinutes" INTEGER NOT NULL,
    "status" "PlacementStatus" NOT NULL DEFAULT 'active',
    "endedAt" TIMESTAMP(3),
    "endedById" TEXT,
    "endedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "placement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "time_entry" (
    "id" TEXT NOT NULL,
    "placementId" TEXT NOT NULL,
    "entryDate" DATE NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "breakMinutes" INTEGER NOT NULL DEFAULT 0,
    "minutes" INTEGER NOT NULL,
    "task" TEXT NOT NULL,
    "status" "TimeEntryStatus" NOT NULL DEFAULT 'draft',
    "submittedAt" TIMESTAMP(3),
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "time_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weekly_report" (
    "id" TEXT NOT NULL,
    "placementId" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "weekEnd" DATE NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "documentId" TEXT NOT NULL,
    "approvedMinutes" INTEGER NOT NULL DEFAULT 0,
    "status" "WeeklyReportStatus" NOT NULL DEFAULT 'submitted',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "rejectionReason" TEXT,
    "employerComment" TEXT,
    "employerCommentedAt" TIMESTAMP(3),
    "employerCommentedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weekly_report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evaluation" (
    "id" TEXT NOT NULL,
    "placementId" TEXT NOT NULL,
    "evaluatorId" TEXT NOT NULL,
    "evaluatorRole" "EvaluationRole" NOT NULL,
    "status" "EvaluationStatus" NOT NULL DEFAULT 'draft',
    "summaryScore" DECIMAL(3,2),
    "comments" TEXT,
    "submittedAt" TIMESTAMP(3),
    "reopenedAt" TIMESTAMP(3),
    "reopenedById" TEXT,
    "reopenReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "evaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evaluation_score" (
    "id" TEXT NOT NULL,
    "evaluationId" TEXT NOT NULL,
    "criterion" "EvaluationCriterion" NOT NULL,
    "score" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "evaluation_score_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "completion" (
    "id" TEXT NOT NULL,
    "placementId" TEXT NOT NULL,
    "status" "CompletionStatus" NOT NULL DEFAULT 'pending',
    "employerConfirmedAt" TIMESTAMP(3),
    "employerConfirmedById" TEXT,
    "adviserConfirmedAt" TIMESTAMP(3),
    "adviserConfirmedById" TEXT,
    "formDocumentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "completion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consent_record" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_subject_request" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "type" "DataSubjectRequestType" NOT NULL,
    "details" TEXT NOT NULL,
    "status" "DataSubjectRequestStatus" NOT NULL DEFAULT 'submitted',
    "decision" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_subject_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_profile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "middleName" TEXT,
    "lastName" TEXT NOT NULL,
    "extensionName" TEXT,
    "yearLevel" INTEGER NOT NULL,
    "programId" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_case" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "moaId" TEXT,
    "auditorId" TEXT,
    "status" "VerificationStatus" NOT NULL DEFAULT 'draft',
    "submittedAt" TIMESTAMP(3),
    "decidedAt" TIMESTAMP(3),
    "decisionReason" TEXT,
    "reopenedAt" TIMESTAMP(3),
    "reopenedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verification_case_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_case_document" (
    "caseId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_case_document_pkey" PRIMARY KEY ("caseId","documentId")
);

-- CreateTable
CREATE TABLE "accreditation" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "AccreditationStatus" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "accreditation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "program_institutionId_idx" ON "program"("institutionId");

-- CreateIndex
CREATE UNIQUE INDEX "program_institutionId_code_key" ON "program"("institutionId", "code");

-- CreateIndex
CREATE INDEX "practicum_course_programId_idx" ON "practicum_course"("programId");

-- CreateIndex
CREATE UNIQUE INDEX "practicum_course_programId_code_key" ON "practicum_course"("programId", "code");

-- CreateIndex
CREATE INDEX "term_institutionId_state_idx" ON "term"("institutionId", "state");

-- CreateIndex
CREATE INDEX "term_startsAt_endsAt_idx" ON "term"("startsAt", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "term_institutionId_code_key" ON "term"("institutionId", "code");

-- CreateIndex
CREATE INDEX "section_programId_termId_idx" ON "section"("programId", "termId");

-- CreateIndex
CREATE UNIQUE INDEX "section_termId_code_key" ON "section"("termId", "code");

-- CreateIndex
CREATE INDEX "section_course_adviserId_sectionId_idx" ON "section_course"("adviserId", "sectionId");

-- CreateIndex
CREATE INDEX "section_course_practicumCourseId_idx" ON "section_course"("practicumCourseId");

-- CreateIndex
CREATE UNIQUE INDEX "section_course_sectionId_practicumCourseId_key" ON "section_course"("sectionId", "practicumCourseId");

-- CreateIndex
CREATE INDEX "course_enrollment_sectionCourseId_status_idx" ON "course_enrollment"("sectionCourseId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "course_enrollment_profileId_sectionCourseId_key" ON "course_enrollment"("profileId", "sectionCourseId");

-- CreateIndex
CREATE INDEX "application_postingId_status_idx" ON "application"("postingId", "status");

-- CreateIndex
CREATE INDEX "application_profileId_status_idx" ON "application"("profileId", "status");

-- CreateIndex
CREATE INDEX "interview_applicationId_scheduledAt_idx" ON "interview"("applicationId", "scheduledAt");

-- CreateIndex
CREATE INDEX "offer_applicationId_status_idx" ON "offer"("applicationId", "status");

-- CreateIndex
CREATE INDEX "offer_status_responseDeadline_idx" ON "offer"("status", "responseDeadline");

-- CreateIndex
CREATE INDEX "archive_record_archivedAt_idx" ON "archive_record"("archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "archive_record_entityType_entityId_key" ON "archive_record"("entityType", "entityId");

-- CreateIndex
CREATE UNIQUE INDEX "document_storageKey_key" ON "document"("storageKey");

-- CreateIndex
CREATE INDEX "document_ownerId_type_idx" ON "document"("ownerId", "type");

-- CreateIndex
CREATE INDEX "document_uploadedById_idx" ON "document"("uploadedById");

-- CreateIndex
CREATE INDEX "document_scanStatus_idx" ON "document"("scanStatus");

-- CreateIndex
CREATE UNIQUE INDEX "permission_resource_action_key" ON "permission"("resource", "action");

-- CreateIndex
CREATE INDEX "role_permission_role_allowed_idx" ON "role_permission"("role", "allowed");

-- CreateIndex
CREATE UNIQUE INDEX "role_permission_role_permissionId_key" ON "role_permission"("role", "permissionId");

-- CreateIndex
CREATE INDEX "posting_status_applicationDeadline_idx" ON "posting"("status", "applicationDeadline");

-- CreateIndex
CREATE INDEX "posting_programId_termId_status_idx" ON "posting"("programId", "termId", "status");

-- CreateIndex
CREATE INDEX "posting_companyId_status_idx" ON "posting"("companyId", "status");

-- CreateIndex
CREATE INDEX "posting_searchVector_idx" ON "posting" USING GIN ("searchVector");

-- CreateIndex
CREATE INDEX "notification_userId_readAt_idx" ON "notification"("userId", "readAt");

-- CreateIndex
CREATE INDEX "notification_status_createdAt_idx" ON "notification"("status", "createdAt");

-- CreateIndex
CREATE INDEX "company_status_idx" ON "company"("status");

-- CreateIndex
CREATE INDEX "company_name_idx" ON "company"("name");

-- CreateIndex
CREATE INDEX "company_membership_userId_status_idx" ON "company_membership"("userId", "status");

-- CreateIndex
CREATE INDEX "company_membership_companyId_status_idx" ON "company_membership"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "company_membership_companyId_userId_key" ON "company_membership"("companyId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "company_document_documentId_key" ON "company_document"("documentId");

-- CreateIndex
CREATE INDEX "company_document_companyId_type_status_idx" ON "company_document"("companyId", "type", "status");

-- CreateIndex
CREATE UNIQUE INDEX "moa_documentId_key" ON "moa"("documentId");

-- CreateIndex
CREATE INDEX "moa_companyId_status_endsAt_idx" ON "moa"("companyId", "status", "endsAt");

-- CreateIndex
CREATE INDEX "outbox_event_status_availableAt_idx" ON "outbox_event"("status", "availableAt");

-- CreateIndex
CREATE INDEX "outbox_event_type_createdAt_idx" ON "outbox_event"("type", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "placement_applicationId_key" ON "placement"("applicationId");

-- CreateIndex
CREATE INDEX "placement_profileId_status_idx" ON "placement"("profileId", "status");

-- CreateIndex
CREATE INDEX "placement_sectionCourseId_status_idx" ON "placement"("sectionCourseId", "status");

-- CreateIndex
CREATE INDEX "placement_adviserId_status_idx" ON "placement"("adviserId", "status");

-- CreateIndex
CREATE INDEX "placement_companyId_status_idx" ON "placement"("companyId", "status");

-- CreateIndex
CREATE INDEX "placement_termId_status_idx" ON "placement"("termId", "status");

-- CreateIndex
CREATE INDEX "time_entry_placementId_status_entryDate_idx" ON "time_entry"("placementId", "status", "entryDate");

-- CreateIndex
CREATE INDEX "time_entry_decidedById_idx" ON "time_entry"("decidedById");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_report_documentId_key" ON "weekly_report"("documentId");

-- CreateIndex
CREATE INDEX "weekly_report_placementId_status_idx" ON "weekly_report"("placementId", "status");

-- CreateIndex
CREATE INDEX "weekly_report_status_weekEnd_idx" ON "weekly_report"("status", "weekEnd");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_report_placementId_weekStart_revision_key" ON "weekly_report"("placementId", "weekStart", "revision");

-- CreateIndex
CREATE INDEX "evaluation_placementId_status_idx" ON "evaluation"("placementId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "evaluation_placementId_evaluatorRole_key" ON "evaluation"("placementId", "evaluatorRole");

-- CreateIndex
CREATE UNIQUE INDEX "evaluation_score_evaluationId_criterion_key" ON "evaluation_score"("evaluationId", "criterion");

-- CreateIndex
CREATE UNIQUE INDEX "completion_placementId_key" ON "completion"("placementId");

-- CreateIndex
CREATE UNIQUE INDEX "completion_formDocumentId_key" ON "completion"("formDocumentId");

-- CreateIndex
CREATE INDEX "consent_record_userId_acceptedAt_idx" ON "consent_record"("userId", "acceptedAt");

-- CreateIndex
CREATE UNIQUE INDEX "consent_record_userId_policyVersion_key" ON "consent_record"("userId", "policyVersion");

-- CreateIndex
CREATE INDEX "data_subject_request_profileId_status_idx" ON "data_subject_request"("profileId", "status");

-- CreateIndex
CREATE INDEX "data_subject_request_status_createdAt_idx" ON "data_subject_request"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "student_profile_userId_key" ON "student_profile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "student_profile_studentId_key" ON "student_profile"("studentId");

-- CreateIndex
CREATE INDEX "student_profile_programId_yearLevel_idx" ON "student_profile"("programId", "yearLevel");

-- CreateIndex
CREATE INDEX "student_profile_lastName_firstName_idx" ON "student_profile"("lastName", "firstName");

-- CreateIndex
CREATE INDEX "verification_case_status_auditorId_idx" ON "verification_case"("status", "auditorId");

-- CreateIndex
CREATE INDEX "verification_case_companyId_status_idx" ON "verification_case"("companyId", "status");

-- CreateIndex
CREATE INDEX "verification_case_programId_termId_idx" ON "verification_case"("programId", "termId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_case_companyId_programId_termId_key" ON "verification_case"("companyId", "programId", "termId");

-- CreateIndex
CREATE UNIQUE INDEX "accreditation_caseId_key" ON "accreditation"("caseId");

-- CreateIndex
CREATE INDEX "accreditation_status_endsAt_idx" ON "accreditation"("status", "endsAt");

-- CreateIndex
CREATE INDEX "user_role_assignment_userId_status_idx" ON "user_role_assignment"("userId", "status");

-- AddForeignKey
ALTER TABLE "program" ADD CONSTRAINT "program_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practicum_course" ADD CONSTRAINT "practicum_course_programId_fkey" FOREIGN KEY ("programId") REFERENCES "program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "term" ADD CONSTRAINT "term_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "section" ADD CONSTRAINT "section_programId_fkey" FOREIGN KEY ("programId") REFERENCES "program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "section" ADD CONSTRAINT "section_termId_fkey" FOREIGN KEY ("termId") REFERENCES "term"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "section_course" ADD CONSTRAINT "section_course_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "section_course" ADD CONSTRAINT "section_course_practicumCourseId_fkey" FOREIGN KEY ("practicumCourseId") REFERENCES "practicum_course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_enrollment" ADD CONSTRAINT "course_enrollment_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "student_profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_enrollment" ADD CONSTRAINT "course_enrollment_sectionCourseId_fkey" FOREIGN KEY ("sectionCourseId") REFERENCES "section_course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application" ADD CONSTRAINT "application_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "posting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application" ADD CONSTRAINT "application_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "student_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application" ADD CONSTRAINT "application_resumeDocumentId_fkey" FOREIGN KEY ("resumeDocumentId") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application" ADD CONSTRAINT "application_coverLetterDocumentId_fkey" FOREIGN KEY ("coverLetterDocumentId") REFERENCES "document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview" ADD CONSTRAINT "interview_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer" ADD CONSTRAINT "offer_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posting" ADD CONSTRAINT "posting_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posting" ADD CONSTRAINT "posting_programId_fkey" FOREIGN KEY ("programId") REFERENCES "program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posting" ADD CONSTRAINT "posting_termId_fkey" FOREIGN KEY ("termId") REFERENCES "term"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_membership" ADD CONSTRAINT "company_membership_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_document" ADD CONSTRAINT "company_document_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_document" ADD CONSTRAINT "company_document_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moa" ADD CONSTRAINT "moa_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moa" ADD CONSTRAINT "moa_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "student_profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_programId_fkey" FOREIGN KEY ("programId") REFERENCES "program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_sectionCourseId_fkey" FOREIGN KEY ("sectionCourseId") REFERENCES "section_course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_termId_fkey" FOREIGN KEY ("termId") REFERENCES "term"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_entry" ADD CONSTRAINT "time_entry_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "placement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_report" ADD CONSTRAINT "weekly_report_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "placement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_report" ADD CONSTRAINT "weekly_report_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluation" ADD CONSTRAINT "evaluation_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "placement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluation_score" ADD CONSTRAINT "evaluation_score_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "evaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "completion" ADD CONSTRAINT "completion_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "placement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "completion" ADD CONSTRAINT "completion_formDocumentId_fkey" FOREIGN KEY ("formDocumentId") REFERENCES "document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_subject_request" ADD CONSTRAINT "data_subject_request_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "student_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profile" ADD CONSTRAINT "student_profile_programId_fkey" FOREIGN KEY ("programId") REFERENCES "program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_case" ADD CONSTRAINT "verification_case_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_case" ADD CONSTRAINT "verification_case_programId_fkey" FOREIGN KEY ("programId") REFERENCES "program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_case" ADD CONSTRAINT "verification_case_termId_fkey" FOREIGN KEY ("termId") REFERENCES "term"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_case" ADD CONSTRAINT "verification_case_moaId_fkey" FOREIGN KEY ("moaId") REFERENCES "moa"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_case_document" ADD CONSTRAINT "verification_case_document_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "verification_case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_case_document" ADD CONSTRAINT "verification_case_document_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accreditation" ADD CONSTRAINT "accreditation_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "verification_case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Enforce one active role assignment per user. Prisma does not model partial indexes.
CREATE UNIQUE INDEX "user_role_assignment_one_active_key"
  ON "user_role_assignment"("userId")
  WHERE "revokedAt" IS NULL;
