-- Admin convergence: whole hours, the audit archive time, the notice delivery
-- fields, and the duplicate guards.
--
-- The OJT values move from minutes to whole hours. The course requirement, the
-- placement course hours, the approved hours, and the completion snapshot all
-- use whole hours after this migration.

-- AlterTable: the audit row holds the archive time.
ALTER TABLE "audit_event" ADD COLUMN "archivedAt" TIMESTAMP(3);

-- DropTable: the unused archive copy table. The row state holds the archive.
DROP TABLE "archive_record";

-- AlterTable: the invitation holds the name from the form.
ALTER TABLE "invitation" ADD COLUMN "name" TEXT;

-- AlterTable: the notice holds the delivery facts.
ALTER TABLE "notification"
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "readAt" TIMESTAMP(3),
  ADD COLUMN "relatedId" TEXT,
  ADD COLUMN "relatedType" TEXT;

-- AlterTable: the course requirement moves to whole hours.
ALTER TABLE "practicum_course" ADD COLUMN "defaultHours" INTEGER NOT NULL DEFAULT 300;
UPDATE "practicum_course"
SET "defaultHours" = GREATEST(1, ROUND("defaultMinutes" / 60.0)::integer);
ALTER TABLE "practicum_course" DROP COLUMN "defaultMinutes";

-- AlterTable: the placement course hours move to whole hours.
-- A clearance placement has no course target. It stays empty.
ALTER TABLE "placement" ADD COLUMN "courseHours" INTEGER;
UPDATE "placement" p
SET "courseHours" = GREATEST(
  1,
  COALESCE(
    (
      SELECT c."defaultHours"
      FROM "section_course" sc
      JOIN "practicum_course" c ON c."id" = sc."practicumCourseId"
      WHERE sc."id" = p."sectionCourseId"
    ),
    ROUND(p."courseMinutes" / 60.0)::integer
  )
)
WHERE p."courseMinutes" IS NOT NULL;

-- The origin check holds the course target. Move it to the hours column.
ALTER TABLE "placement" DROP CONSTRAINT "placement_origin_check";
ALTER TABLE "placement" DROP COLUMN "courseMinutes";
ALTER TABLE "placement" ADD CONSTRAINT "placement_origin_check" CHECK (
  ("clearanceId" IS NULL AND "applicationId" IS NOT NULL AND "companyId" IS NOT NULL AND "courseHours" IS NOT NULL)
  OR ("clearanceId" IS NOT NULL AND "applicationId" IS NULL AND "courseHours" IS NULL)
);

-- AlterTable: the weekly report approved hours move to whole hours.
ALTER TABLE "weekly_report" ADD COLUMN "approvedHours" INTEGER NOT NULL DEFAULT 0;
UPDATE "weekly_report"
SET "approvedHours" = GREATEST(0, ROUND("approvedMinutes" / 60.0)::integer);
ALTER TABLE "weekly_report" DROP COLUMN "approvedMinutes";

-- AlterTable: the completion snapshot holds the approved hours.
ALTER TABLE "completion" ADD COLUMN "approvedHours" INTEGER;
UPDATE "completion"
SET "approvedHours" = ROUND("approvedMinutes" / 60.0)::integer
WHERE "approvedMinutes" IS NOT NULL;
ALTER TABLE "completion" DROP COLUMN "approvedMinutes";

-- CreateIndex
CREATE INDEX "audit_event_archivedAt_idx" ON "audit_event"("archivedAt");

-- CreateIndex: one company record for one name and address pair.
CREATE UNIQUE INDEX "company_name_address_key" ON "company"("name", "address");

-- CreateIndex
CREATE INDEX "notification_relatedType_relatedId_idx" ON "notification"("relatedType", "relatedId");

-- CreateIndex: one student record for one email.
CREATE UNIQUE INDEX "student_profile_email_key" ON "student_profile"("email");
