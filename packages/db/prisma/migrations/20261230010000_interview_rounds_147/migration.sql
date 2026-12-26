CREATE TYPE "InterviewMode" AS ENUM ('onsite', 'phone', 'video');
CREATE TYPE "InterviewAttendanceOutcome" AS ENUM ('completed', 'absent');
CREATE TYPE "InterviewRescheduleStatus" AS ENUM ('pending', 'approved', 'alternative_proposed', 'declined', 'withdrawn', 'cancelled');
CREATE TYPE "InterviewCancellationKind" AS ENUM ('withdrawal', 'rejection', 'competing_closure', 'takedown', 'vacancy', 'representative');

CREATE TABLE "interview_rounds" (
  "id" BIGSERIAL PRIMARY KEY,
  "slug" VARCHAR(160) NOT NULL,
  "application_id" BIGINT NOT NULL,
  "round_number" INT NOT NULL,
  "title" VARCHAR(160),
  "mode" "InterviewMode" NOT NULL,
  "starts_at" TIMESTAMPTZ(6) NOT NULL,
  "duration_minutes" INT NOT NULL DEFAULT 30,
  "instructions" TEXT,
  "location" TEXT,
  "phone_contact" VARCHAR(80),
  "video_link" TEXT,
  "original_starts_at" TIMESTAMPTZ(6) NOT NULL,
  "original_duration_minutes" INT NOT NULL DEFAULT 30,
  "schedule_version" INT NOT NULL DEFAULT 1,
  "rsvp_at" TIMESTAMPTZ(6),
  "attendance_outcome" "InterviewAttendanceOutcome",
  "attendance_recorded_at" TIMESTAMPTZ(6),
  "attendance_recorded_by_id" BIGINT,
  "attendance_note" TEXT,
  "cancelled_at" TIMESTAMPTZ(6),
  "cancel_reason" TEXT,
  "cancel_kind" "InterviewCancellationKind",
  "created_by_id" BIGINT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "interview_rounds_duration_check"
    CHECK ("duration_minutes" BETWEEN 5 AND 480),
  CONSTRAINT "interview_rounds_original_duration_check"
    CHECK ("original_duration_minutes" BETWEEN 5 AND 480),
  CONSTRAINT "interview_rounds_round_number_check"
    CHECK ("round_number" > 0),
  CONSTRAINT "interview_rounds_application_id_fkey"
    FOREIGN KEY ("application_id") REFERENCES "applications" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "interview_rounds_created_by_id_fkey"
    FOREIGN KEY ("created_by_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  CONSTRAINT "interview_rounds_attendance_recorded_by_id_fkey"
    FOREIGN KEY ("attendance_recorded_by_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX "interview_rounds_slug_key" ON "interview_rounds" ("slug");
CREATE UNIQUE INDEX "uq_interview_round_application_round"
  ON "interview_rounds" ("application_id", "round_number");
CREATE INDEX "idx_interview_rounds_application_starts_at"
  ON "interview_rounds" ("application_id", "starts_at");
CREATE INDEX "idx_interview_rounds_starts_at" ON "interview_rounds" ("starts_at");
CREATE INDEX "idx_interview_rounds_created_by_id" ON "interview_rounds" ("created_by_id");
CREATE INDEX "idx_interview_rounds_attendance_recorded_by_id"
  ON "interview_rounds" ("attendance_recorded_by_id");

CREATE TABLE "interview_reschedule_requests" (
  "id" BIGSERIAL PRIMARY KEY,
  "slug" VARCHAR(160) NOT NULL,
  "interview_id" BIGINT NOT NULL,
  "application_id" BIGINT NOT NULL,
  "requested_by_id" BIGINT,
  "requested_by_role" VARCHAR(30) NOT NULL,
  "reason" TEXT NOT NULL,
  "proposed_starts_at" TIMESTAMPTZ(6),
  "proposed_duration_minutes" INT,
  "status" "InterviewRescheduleStatus" NOT NULL DEFAULT 'pending',
  "alternative_starts_at" TIMESTAMPTZ(6),
  "alternative_duration_minutes" INT,
  "decided_by_id" BIGINT,
  "decided_at" TIMESTAMPTZ(6),
  "decision_reason" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "interview_reschedule_requests_duration_check"
    CHECK ("proposed_duration_minutes" IS NULL OR "proposed_duration_minutes" BETWEEN 5 AND 480),
  CONSTRAINT "interview_reschedule_requests_alternative_duration_check"
    CHECK ("alternative_duration_minutes" IS NULL OR "alternative_duration_minutes" BETWEEN 5 AND 480),
  CONSTRAINT "interview_reschedule_requests_interview_id_fkey"
    FOREIGN KEY ("interview_id") REFERENCES "interview_rounds" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "interview_reschedule_requests_application_id_fkey"
    FOREIGN KEY ("application_id") REFERENCES "applications" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "interview_reschedule_requests_requested_by_id_fkey"
    FOREIGN KEY ("requested_by_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  CONSTRAINT "interview_reschedule_requests_decided_by_id_fkey"
    FOREIGN KEY ("decided_by_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX "interview_reschedule_requests_slug_key"
  ON "interview_reschedule_requests" ("slug");
CREATE UNIQUE INDEX "uq_open_interview_reschedule"
  ON "interview_reschedule_requests" ("interview_id")
  WHERE "status" IN ('pending', 'alternative_proposed');
CREATE INDEX "idx_interview_reschedule_requests_interview_created_at"
  ON "interview_reschedule_requests" ("interview_id", "created_at");
CREATE INDEX "idx_interview_reschedule_requests_application_id"
  ON "interview_reschedule_requests" ("application_id");
CREATE INDEX "idx_interview_reschedule_requests_status"
  ON "interview_reschedule_requests" ("status");
CREATE INDEX "idx_interview_reschedule_requests_requested_by_id"
  ON "interview_reschedule_requests" ("requested_by_id");
CREATE INDEX "idx_interview_reschedule_requests_decided_by_id"
  ON "interview_reschedule_requests" ("decided_by_id");

WITH latest_interviews AS (
  SELECT DISTINCT ON (app.id)
    app.id AS application_id,
    app.slug AS application_slug,
    logged.id AS audit_id,
    logged.created_at AS created_at,
    logged.actor_id AS actor_id,
    logged.new_values AS new_values
  FROM applications app
  JOIN audit_logs logged
    ON logged.action = 'application.interview'
    AND logged.entity_type = 'application'
    AND (
      logged.entity_slug = app.slug
      OR (logged.entity_slug IS NULL AND logged.entity_id = app.id)
    )
  ORDER BY app.id, logged.created_at DESC, logged.id DESC
)
INSERT INTO interview_rounds (
  slug,
  application_id,
  round_number,
  title,
  mode,
  starts_at,
  duration_minutes,
  instructions,
  location,
  phone_contact,
  video_link,
  original_starts_at,
  original_duration_minutes,
  schedule_version,
  rsvp_at,
  cancelled_at,
  cancel_reason,
  cancel_kind,
  created_by_id,
  created_at,
  updated_at
)
SELECT
  'legacy-interview-' || latest.audit_id,
  latest.application_id,
  1,
  NULL,
  CASE
    WHEN latest.new_values->>'mode' IN ('onsite', 'phone', 'video')
      THEN (latest.new_values->>'mode')::"InterviewMode"
    ELSE 'onsite'::"InterviewMode"
  END,
  (latest.new_values->>'scheduledAt')::timestamptz,
  30,
  NULLIF(latest.new_values->>'notes', ''),
  NULL,
  NULL,
  NULL,
  (latest.new_values->>'scheduledAt')::timestamptz,
  30,
  1,
  (
    SELECT MIN(confirmed.created_at)
    FROM audit_logs confirmed
    WHERE confirmed.action = 'application.interview_confirm'
      AND confirmed.entity_type = 'application'
      AND (
        confirmed.entity_slug = latest.application_slug
        OR (confirmed.entity_slug IS NULL AND confirmed.entity_id = latest.application_id)
      )
      AND (confirmed.created_at > latest.created_at OR (confirmed.created_at = latest.created_at AND confirmed.id > latest.audit_id))
  ),
  cancelled.created_at,
  cancelled.reason,
  CASE WHEN cancelled.created_at IS NULL THEN NULL ELSE 'representative'::"InterviewCancellationKind" END,
  CASE
    WHEN EXISTS (SELECT 1 FROM users WHERE users.id = latest.actor_id)
      THEN latest.actor_id
    ELSE NULL
  END,
  latest.created_at,
  COALESCE(cancelled.created_at, latest.created_at)
FROM latest_interviews latest
LEFT JOIN LATERAL (
  SELECT cancelled_row.created_at, cancelled_row.reason
  FROM audit_logs cancelled_row
  WHERE cancelled_row.action = 'application.interview_cancel'
    AND cancelled_row.entity_type = 'application'
    AND (
      cancelled_row.entity_slug = latest.application_slug
      OR (cancelled_row.entity_slug IS NULL AND cancelled_row.entity_id = latest.application_id)
    )
    AND (cancelled_row.created_at > latest.created_at OR (cancelled_row.created_at = latest.created_at AND cancelled_row.id > latest.audit_id))
  ORDER BY cancelled_row.created_at ASC, cancelled_row.id ASC
  LIMIT 1
) cancelled ON TRUE
WHERE latest.new_values IS NOT NULL
  AND (latest.new_values->>'scheduledAt') ~ '^\d{4}-\d{2}-\d{2}T'
  AND NOT EXISTS (
    SELECT 1
    FROM interview_rounds existing
    WHERE existing.application_id = latest.application_id
      AND existing.round_number = 1
  );
