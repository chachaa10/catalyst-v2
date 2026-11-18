-- Sync the schema with docs/design/shared/data-model.md and matching.md.
-- The migration keeps the existing data. Enum values map to the new states.

-- CreateEnum
CREATE TYPE "UserState" AS ENUM ('invited', 'pending_approval', 'active', 'deactivated');

-- CreateEnum
CREATE TYPE "SkillState" AS ENUM ('active', 'retired');

-- CreateEnum
CREATE TYPE "MatchFeedbackKind" AS ENUM ('not_interested', 'other');

-- CreateEnum
CREATE TYPE "AnnouncementStatus" AS ENUM ('posted', 'removed', 'expired');

-- CreateEnum
CREATE TYPE "StudentState" AS ENUM ('active', 'inactive', 'superseded');

-- CreateEnum
CREATE TYPE "WorkModePreference" AS ENUM ('onsite', 'remote', 'hybrid', 'any');

-- CreateEnum
CREATE TYPE "VerificationFailedItem" AS ENUM ('licence', 'registration', 'moa', 'program', 'term');

-- AlterEnum: map the old data subject states.
BEGIN;
CREATE TYPE "DataSubjectRequestStatus_new" AS ENUM ('submitted', 'approved', 'rejected');
ALTER TABLE "public"."data_subject_request" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "data_subject_request"
    ALTER COLUMN "status" TYPE "DataSubjectRequestStatus_new"
    USING (
        CASE "status"::text
            WHEN 'under_review' THEN 'submitted'
            ELSE "status"::text
        END
    )::"DataSubjectRequestStatus_new";
ALTER TYPE "DataSubjectRequestStatus" RENAME TO "DataSubjectRequestStatus_old";
ALTER TYPE "DataSubjectRequestStatus_new" RENAME TO "DataSubjectRequestStatus";
DROP TYPE "public"."DataSubjectRequestStatus_old";
ALTER TABLE "data_subject_request" ALTER COLUMN "status" SET DEFAULT 'submitted';
COMMIT;

-- AlterEnum: map the old notification states.
BEGIN;
CREATE TYPE "NotificationStatus_new" AS ENUM ('queued', 'sent', 'failed');
ALTER TABLE "public"."notification" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "notification"
    ALTER COLUMN "status" TYPE "NotificationStatus_new"
    USING (
        CASE "status"::text
            WHEN 'pending' THEN 'queued'
            ELSE "status"::text
        END
    )::"NotificationStatus_new";
ALTER TYPE "NotificationStatus" RENAME TO "NotificationStatus_old";
ALTER TYPE "NotificationStatus_new" RENAME TO "NotificationStatus";
DROP TYPE "public"."NotificationStatus_old";
ALTER TABLE "notification" ALTER COLUMN "status" SET DEFAULT 'queued';
COMMIT;

-- AlterEnum: map the old outbox states.
BEGIN;
CREATE TYPE "OutboxStatus_new" AS ENUM ('pending', 'processing', 'done', 'failed');
ALTER TABLE "public"."outbox_event" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "outbox_event"
    ALTER COLUMN "status" TYPE "OutboxStatus_new"
    USING (
        CASE "status"::text
            WHEN 'sent' THEN 'done'
            ELSE "status"::text
        END
    )::"OutboxStatus_new";
ALTER TYPE "OutboxStatus" RENAME TO "OutboxStatus_old";
ALTER TYPE "OutboxStatus_new" RENAME TO "OutboxStatus";
DROP TYPE "public"."OutboxStatus_old";
ALTER TABLE "outbox_event" ALTER COLUMN "status" SET DEFAULT 'pending';
COMMIT;

-- AlterEnum: map the old scan states.
BEGIN;
CREATE TYPE "ScanStatus_new" AS ENUM ('uploaded', 'checking', 'ready', 'rejected');
ALTER TABLE "public"."document" ALTER COLUMN "scanStatus" DROP DEFAULT;
ALTER TABLE "document"
    ALTER COLUMN "scanStatus" TYPE "ScanStatus_new"
    USING (
        CASE "scanStatus"::text
            WHEN 'pending' THEN 'uploaded'
            WHEN 'clean' THEN 'ready'
            WHEN 'infected' THEN 'rejected'
            WHEN 'failed' THEN 'rejected'
            ELSE 'uploaded'
        END
    )::"ScanStatus_new";
ALTER TYPE "ScanStatus" RENAME TO "ScanStatus_old";
ALTER TYPE "ScanStatus_new" RENAME TO "ScanStatus";
DROP TYPE "public"."ScanStatus_old";
ALTER TABLE "document" ALTER COLUMN "scanStatus" SET DEFAULT 'uploaded';
COMMIT;

-- AlterEnum
ALTER TYPE "VerificationStatus" ADD VALUE 'closed_unapproved';

-- AlterTable: application
ALTER TABLE "application" ADD COLUMN "consentAt" TIMESTAMP(3),
ADD COLUMN "withdrawCount" INTEGER NOT NULL DEFAULT 0;

UPDATE "application"
SET "consentAt" = "submittedAt"
WHERE "consentAt" IS NULL;

ALTER TABLE "application" ALTER COLUMN "consentAt" SET NOT NULL;

-- AlterTable: audit_event
ALTER TABLE "audit_event" ADD COLUMN "requestId" TEXT;

-- AlterTable: company_document
ALTER TABLE "company_document" RENAME COLUMN "expiresAt" TO "validTo";
ALTER TABLE "company_document" ADD COLUMN "validFrom" TIMESTAMP(3);

-- AlterTable: completion
ALTER TABLE "completion" ADD COLUMN "adviserEvaluationSummary" TEXT,
ADD COLUMN "adviserName" TEXT,
ADD COLUMN "approvedMinutes" INTEGER,
ADD COLUMN "companyName" TEXT,
ADD COLUMN "employerEvaluationSummary" TEXT,
ADD COLUMN "employerName" TEXT,
ADD COLUMN "snapshot" JSONB,
ADD COLUMN "studentName" TEXT;

-- AlterTable: course_enrollment
ALTER TABLE "course_enrollment" ADD COLUMN "endedAt" TIMESTAMP(3),
ADD COLUMN "startedAt" TIMESTAMP(3),
ADD COLUMN "termId" TEXT;

UPDATE "course_enrollment"
SET "startedAt" = "createdAt"
WHERE "startedAt" IS NULL;

UPDATE "course_enrollment" AS ce
SET "termId" = s."termId"
FROM "section_course" AS sc
JOIN "section" AS s ON s."id" = sc."sectionId"
WHERE sc."id" = ce."sectionCourseId";

ALTER TABLE "course_enrollment" ALTER COLUMN "startedAt" SET NOT NULL;
ALTER TABLE "course_enrollment" ALTER COLUMN "startedAt" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "course_enrollment" ALTER COLUMN "termId" SET NOT NULL;

-- AlterTable: data_subject_request
ALTER TABLE "data_subject_request" ADD COLUMN "actionTaken" TEXT;

-- AlterTable: document
ALTER TABLE "document" RENAME COLUMN "mimeType" TO "declaredType";
ALTER TABLE "document" ADD COLUMN "detectedType" TEXT,
ADD COLUMN "ownerType" TEXT;

UPDATE "document"
SET "ownerType" = 'user'
WHERE "ownerType" IS NULL;

ALTER TABLE "document" ALTER COLUMN "ownerType" SET NOT NULL;

-- AlterTable: notification
ALTER TABLE "notification" DROP COLUMN "readAt";

-- AlterTable: placement
ALTER TABLE "placement" ADD COLUMN "companyName" TEXT,
ADD COLUMN "sectionCourseCode" TEXT,
ADD COLUMN "studentName" TEXT;

UPDATE "placement" AS p
SET "companyName" = c."name"
FROM "company" AS c
WHERE c."id" = p."companyId";

UPDATE "placement" AS p
SET "sectionCourseCode" = s."code"
FROM "section_course" AS sc
JOIN "section" AS s ON s."id" = sc."sectionId"
WHERE sc."id" = p."sectionCourseId";

UPDATE "placement" AS p
SET "studentName" = trim(
    concat_ws(
        ' ',
        sp."firstName",
        NULLIF(sp."middleName", ''),
        sp."lastName",
        NULLIF(sp."extensionName", '')
    )
)
FROM "student_profile" AS sp
WHERE sp."id" = p."profileId";

UPDATE "placement" SET "companyName" = 'Unknown company' WHERE "companyName" IS NULL;
UPDATE "placement" SET "sectionCourseCode" = 'Unknown' WHERE "sectionCourseCode" IS NULL;
UPDATE "placement" SET "studentName" = 'Unknown student' WHERE "studentName" IS NULL;

ALTER TABLE "placement" ALTER COLUMN "companyName" SET NOT NULL;
ALTER TABLE "placement" ALTER COLUMN "sectionCourseCode" SET NOT NULL;
ALTER TABLE "placement" ALTER COLUMN "studentName" SET NOT NULL;

-- AlterTable: section
ALTER TABLE "section" ADD COLUMN "yearLevel" INTEGER;

UPDATE "section"
SET "yearLevel" = COALESCE(substring("code" FROM '(3|4)[A-Z]+$')::integer, 4);

ALTER TABLE "section" ALTER COLUMN "yearLevel" SET NOT NULL;

-- AlterTable: student_profile
ALTER TABLE "student_profile" ADD COLUMN "city" TEXT,
ADD COLUMN "state" "StudentState" NOT NULL DEFAULT 'active',
ADD COLUMN "workMode" "WorkModePreference" NOT NULL DEFAULT 'any';

-- AlterTable: user
ALTER TABLE "user" ADD COLUMN "state" "UserState" NOT NULL DEFAULT 'invited',
ADD COLUMN "username" TEXT;

UPDATE "user" SET "state" = 'active' WHERE "state" = 'invited';

UPDATE "user" AS u
SET "username" = sp."studentId"
FROM "student_profile" AS sp
WHERE sp."userId" = u."id";

-- AlterTable: verification_case
ALTER TABLE "verification_case" ADD COLUMN "failedItem" "VerificationFailedItem";

-- AlterTable: weekly_report
ALTER TABLE "weekly_report" ADD COLUMN "isLate" BOOLEAN NOT NULL DEFAULT false;

-- DropTable
DROP TABLE "consent_record";

-- CreateTable
CREATE TABLE "holiday" (
    "id" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "holiday_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitation" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "username" TEXT,
    "role" "UserRole" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "invitedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skill" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "state" "SkillState" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_skill" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_skill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "posting_skill" (
    "id" TEXT NOT NULL,
    "postingId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "posting_skill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_feedback" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "postingId" TEXT NOT NULL,
    "kind" "MatchFeedbackKind" NOT NULL DEFAULT 'not_interested',
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_setting" (
    "id" TEXT NOT NULL DEFAULT 'global',
    "skillWeight" INTEGER NOT NULL DEFAULT 50,
    "locationWeight" INTEGER NOT NULL DEFAULT 15,
    "workModeWeight" INTEGER NOT NULL DEFAULT 10,
    "dateWeight" INTEGER NOT NULL DEFAULT 15,
    "freshnessWeight" INTEGER NOT NULL DEFAULT 10,
    "strongMin" INTEGER NOT NULL DEFAULT 80,
    "goodMin" INTEGER NOT NULL DEFAULT 60,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "match_setting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement" (
    "id" TEXT NOT NULL,
    "adviserId" TEXT NOT NULL,
    "sectionCourseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "endsAt" TIMESTAMP(3),
    "status" "AnnouncementStatus" NOT NULL DEFAULT 'posted',
    "postedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcement_pkey" PRIMARY KEY ("id")
);

-- Insert the default match setting.
INSERT INTO "match_setting" ("id", "updatedAt") VALUES ('global', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- DropIndex
DROP INDEX "document_ownerId_type_idx";

-- DropIndex
DROP INDEX "student_profile_studentId_key";

-- CreateIndex
CREATE UNIQUE INDEX "holiday_termId_date_key" ON "holiday"("termId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "invitation_tokenHash_key" ON "invitation"("tokenHash");

-- CreateIndex
CREATE INDEX "invitation_email_idx" ON "invitation"("email");

-- CreateIndex
CREATE INDEX "invitation_expiresAt_idx" ON "invitation"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "skill_name_key" ON "skill"("name");

-- CreateIndex
CREATE INDEX "skill_state_category_idx" ON "skill"("state", "category");

-- CreateIndex
CREATE INDEX "student_skill_skillId_idx" ON "student_skill"("skillId");

-- CreateIndex
CREATE UNIQUE INDEX "student_skill_profileId_skillId_key" ON "student_skill"("profileId", "skillId");

-- CreateIndex
CREATE INDEX "posting_skill_skillId_idx" ON "posting_skill"("skillId");

-- CreateIndex
CREATE UNIQUE INDEX "posting_skill_postingId_skillId_key" ON "posting_skill"("postingId", "skillId");

-- CreateIndex
CREATE INDEX "match_feedback_postingId_kind_idx" ON "match_feedback"("postingId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "match_feedback_profileId_postingId_kind_key" ON "match_feedback"("profileId", "postingId", "kind");

-- CreateIndex
CREATE INDEX "announcement_sectionCourseId_status_postedAt_idx" ON "announcement"("sectionCourseId", "status", "postedAt");

-- CreateIndex
CREATE INDEX "announcement_adviserId_status_idx" ON "announcement"("adviserId", "status");

-- CreateIndex
CREATE INDEX "audit_event_requestId_idx" ON "audit_event"("requestId");

-- CreateIndex
CREATE INDEX "course_enrollment_profileId_termId_status_idx" ON "course_enrollment"("profileId", "termId", "status");

-- CreateIndex
CREATE INDEX "document_ownerType_ownerId_type_idx" ON "document"("ownerType", "ownerId", "type");

-- CreateIndex
CREATE INDEX "notification_userId_createdAt_idx" ON "notification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "student_profile_studentId_state_idx" ON "student_profile"("studentId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "user_username_key" ON "user"("username");

-- AddForeignKey
ALTER TABLE "course_enrollment" ADD CONSTRAINT "course_enrollment_termId_fkey" FOREIGN KEY ("termId") REFERENCES "term"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "holiday" ADD CONSTRAINT "holiday_termId_fkey" FOREIGN KEY ("termId") REFERENCES "term"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_skill" ADD CONSTRAINT "student_skill_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "student_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_skill" ADD CONSTRAINT "student_skill_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "skill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posting_skill" ADD CONSTRAINT "posting_skill_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "posting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posting_skill" ADD CONSTRAINT "posting_skill_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "skill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_feedback" ADD CONSTRAINT "match_feedback_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "student_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_feedback" ADD CONSTRAINT "match_feedback_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "posting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement" ADD CONSTRAINT "announcement_sectionCourseId_fkey" FOREIGN KEY ("sectionCourseId") REFERENCES "section_course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Invariants that Prisma cannot declare.
-- Source: docs/architecture.md (Invariants, Indexes) and
-- docs/design/shared/data-model.md section 6.
-- ---------------------------------------------------------------------------

-- Academic records.
ALTER TABLE "section"
    ADD CONSTRAINT "section_yearLevel_range"
    CHECK ("yearLevel" BETWEEN 3 AND 4);

ALTER TABLE "term"
    ADD CONSTRAINT "term_dates_order"
    CHECK ("endsAt" > "startsAt");

ALTER TABLE "course_enrollment"
    ADD CONSTRAINT "course_enrollment_dates_order"
    CHECK ("endedAt" IS NULL OR "endedAt" >= "startedAt");

-- Work records.
ALTER TABLE "posting"
    ADD CONSTRAINT "posting_slots_range"
    CHECK ("slots" > 0 AND "filledSlots" >= 0 AND "filledSlots" <= "slots");

ALTER TABLE "posting"
    ADD CONSTRAINT "posting_dates_order"
    CHECK ("endsAt" > "startsAt");

ALTER TABLE "time_entry"
    ADD CONSTRAINT "time_entry_minutes_positive"
    CHECK ("minutes" > 0);

ALTER TABLE "time_entry"
    ADD CONSTRAINT "time_entry_break_minutes_range"
    CHECK ("breakMinutes" >= 0);

ALTER TABLE "time_entry"
    ADD CONSTRAINT "time_entry_time_order"
    CHECK ("endsAt" > "startsAt");

ALTER TABLE "weekly_report"
    ADD CONSTRAINT "weekly_report_week_order"
    CHECK ("weekEnd" >= "weekStart" AND "revision" >= 1 AND "approvedMinutes" >= 0);

ALTER TABLE "evaluation_score"
    ADD CONSTRAINT "evaluation_score_range"
    CHECK ("score" BETWEEN 1 AND 5);

ALTER TABLE "completion"
    ADD CONSTRAINT "completion_approved_minutes_range"
    CHECK ("approvedMinutes" IS NULL OR "approvedMinutes" >= 0);

-- Company records.
ALTER TABLE "company_document"
    ADD CONSTRAINT "company_document_validity_order"
    CHECK ("validFrom" IS NULL OR "validTo" IS NULL OR "validTo" > "validFrom");

ALTER TABLE "moa"
    ADD CONSTRAINT "moa_dates_order"
    CHECK ("endsAt" > "startsAt");

ALTER TABLE "accreditation"
    ADD CONSTRAINT "accreditation_dates_order"
    CHECK ("endsAt" > "startsAt");

-- Files.
ALTER TABLE "document"
    ADD CONSTRAINT "document_size_positive"
    CHECK ("sizeBytes" > 0);

-- Match settings. One singleton row.
ALTER TABLE "match_setting"
    ADD CONSTRAINT "match_setting_single_row"
    CHECK ("id" = 'global');

ALTER TABLE "match_setting"
    ADD CONSTRAINT "match_setting_weights_total"
    CHECK (
        "skillWeight" >= 0
        AND "locationWeight" >= 0
        AND "workModeWeight" >= 0
        AND "dateWeight" >= 0
        AND "freshnessWeight" >= 0
        AND "skillWeight" + "locationWeight" + "workModeWeight" + "dateWeight" + "freshnessWeight" = 100
    );

ALTER TABLE "match_setting"
    ADD CONSTRAINT "match_setting_bands_order"
    CHECK ("goodMin" >= 0 AND "strongMin" <= 100 AND "strongMin" > "goodMin");

-- One active student record for each student ID (SYS-DD-006).
CREATE UNIQUE INDEX "student_profile_one_active_student_id_key"
    ON "student_profile" ("studentId")
    WHERE "state" = 'active';

-- One active membership for each employer.
CREATE UNIQUE INDEX "company_membership_one_active_key"
    ON "company_membership" ("userId")
    WHERE "status" = 'active';

-- One active enrollment for each student and term.
CREATE UNIQUE INDEX "course_enrollment_one_active_key"
    ON "course_enrollment" ("profileId", "termId")
    WHERE "status" = 'active';

-- One active application for each posting and student.
CREATE UNIQUE INDEX "application_one_active_key"
    ON "application" ("postingId", "profileId")
    WHERE "status" NOT IN ('rejected', 'withdrawn');

-- One open offer for each application.
CREATE UNIQUE INDEX "offer_one_open_key"
    ON "offer" ("applicationId")
    WHERE "status" = 'open';

-- One live placement for each student.
CREATE UNIQUE INDEX "placement_one_live_key"
    ON "placement" ("profileId")
    WHERE "status" = 'active';

-- Two time entries on one placement cannot overlap.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "time_entry"
    ADD CONSTRAINT "time_entry_no_overlap"
    EXCLUDE USING gist (
        "placementId" WITH =,
        tsrange("startsAt", "endsAt", '[)') WITH &&
    );
