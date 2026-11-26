-- LCC release guards: one signed WAR file per placement, decision times after
-- the submission, no overlapping draft shift, and the auditor open queue.
--
-- The guards are additive. They keep the existing rows and the existing API
-- values. The backend must set "placementId" on every new WAR submission.

BEGIN;

-- AlterTable: a WAR submission carries the placement of its report.
-- The placement copy lets the database stop the same signed file from counting
-- hours on two different weeks of one placement.
ALTER TABLE "war_submission" ADD COLUMN "placementId" TEXT;

UPDATE "war_submission" w
SET "placementId" = r."placementId"
FROM "weekly_accomplishment_report" r
WHERE r."id" = w."reportId";

ALTER TABLE "war_submission" ALTER COLUMN "placementId" SET NOT NULL;

-- The report pair is the target of the composite link.
CREATE UNIQUE INDEX "weekly_accomplishment_report_id_placementId_key"
    ON "weekly_accomplishment_report" ("id", "placementId");

-- AlterTable: the report link now holds the placement too.
ALTER TABLE "war_submission" DROP CONSTRAINT "war_submission_reportId_fkey";
ALTER TABLE "war_submission" ADD CONSTRAINT "war_submission_reportId_placementId_fkey"
    FOREIGN KEY ("reportId", "placementId")
    REFERENCES "weekly_accomplishment_report" ("id", "placementId")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "war_submission" ADD CONSTRAINT "war_submission_placementId_fkey"
    FOREIGN KEY ("placementId") REFERENCES "placement" ("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- One signed file for one placement. A repeated upload of the same file does
-- not count hours again, even when the student picks another week.
DROP INDEX "war_submission_reportId_contentSha256_key";
CREATE UNIQUE INDEX "war_submission_placementId_contentSha256_key"
    ON "war_submission" ("placementId", "contentSha256");

-- The course progress and the PEF gate read recorded minutes per placement.
CREATE INDEX "war_submission_placementId_status_idx"
    ON "war_submission" ("placementId", "status");

-- A decision never comes before its own submission.
ALTER TABLE "clearance_submission" ADD CONSTRAINT "clearance_submission_decision_time_check"
    CHECK ("decidedAt" IS NULL OR "decidedAt" >= "submittedAt");

ALTER TABLE "war_submission" ADD CONSTRAINT "war_submission_decision_time_check"
    CHECK ("decidedAt" IS NULL OR "decidedAt" >= "submittedAt");

ALTER TABLE "narrative_submission" ADD CONSTRAINT "narrative_submission_decision_time_check"
    CHECK ("decidedAt" IS NULL OR "decidedAt" >= "submittedAt");

ALTER TABLE "recruitment_submission" ADD CONSTRAINT "recruitment_submission_decision_time_check"
    CHECK ("decidedAt" IS NULL OR "decidedAt" >= "submittedAt");

-- A recorded week holds at most seven full days of minutes.
ALTER TABLE "war_submission" ADD CONSTRAINT "war_submission_recorded_minutes_check"
    CHECK ("recordedMinutes" IS NULL OR "recordedMinutes" BETWEEN 0 AND 10080);

-- A draft day can hold split shifts, and the shifts do not overlap.
ALTER TABLE "war_draft_time_range" ADD CONSTRAINT "war_draft_time_range_no_overlap"
    EXCLUDE USING gist (
        "dayId" WITH =,
        int4range("startMinute", "endMinute", '[)') WITH &&
    );

-- The auditor queue reads open requests by kind and arrival.
CREATE INDEX "recruitment_review_request_open_queue_idx"
    ON "recruitment_review_request" ("kind", "createdAt")
    WHERE "closedAt" IS NULL;

COMMIT;
