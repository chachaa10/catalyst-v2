import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, it } from "vite-plus/test";

import {
  databaseUrl,
  guardTestDatabase,
  repositoryRoot,
  urlForDatabase,
} from "./env";

const migrationName = "20261230010000_interview_rounds_147";

const migrationRoot = path.join(
  repositoryRoot,
  "packages/db/prisma/migrations"
);

const migrationArgs = (name: string) => [
  "-f",
  path.join(migrationRoot, name, "migration.sql"),
];

const psql = (url: string, args: readonly string[]) =>
  execFileSync("psql", [url, "-X", "-v", "ON_ERROR_STOP=1", "-Atq", ...args], {
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

const legacyRows = `
  INSERT INTO institutions (id, slug, name) VALUES (900, 'migration-school', 'Synthetic School');
  INSERT INTO users (id, slug, name, email, given_name, surname, role, status, institution_id) VALUES
    (901, 'legacy-rep', 'Test Representative', 'rep@example.test', 'Test', 'Representative', 'company_representative', 'active', 900),
    (902, 'legacy-student', 'Test Student', 'student@example.test', 'Test', 'Student', 'student', 'active', 900),
    (903, 'legacy-student-two', 'Second Student', 'student2@example.test', 'Second', 'Student', 'student', 'active', 900);
  INSERT INTO companies (id, slug, institution_id, registered_name, industry, address, contact_email, contact_phone, source, status)
  VALUES (904, 'legacy-company', 900, 'Legacy Company', 'Technology', 'Manila', 'rep@example.test', '1234567', 'employer_registered', 'verified');
  INSERT INTO company_branches (id, company_id, address)
  VALUES (905, 904, 'Manila');
  INSERT INTO postings (
    id, slug, company_id, created_by_id, position_title, description, location, work_arrangement,
    available_slots, deadline, status, published_at
  ) VALUES
    (910, 'legacy-posting', 904, 901, 'Legacy Role', 'Existing published description', 'Manila', 'onsite', 2, '2027-04-01', 'published', '2027-03-01T12:00:00Z');
  INSERT INTO applications (id, slug, student_id, posting_id, status, cover_note)
  VALUES
    (920, 'legacy-application', 902, 910, 'submitted', 'Legacy message'),
    (921, 'legacy-cancelled-application', 903, 910, 'submitted', 'Second message');
  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, entity_slug, new_values, reason)
  VALUES
    (901, 'application.interview', 'application', 920, 'legacy-application',
      '{"mode":"video","notes":"Bring a portfolio","scheduledAt":"2027-03-02T01:00:00.000Z"}'::jsonb, NULL),
    (902, 'application.interview_confirm', 'application', 920, 'legacy-application', NULL, NULL),
    (901, 'application.interview', 'application', 921, 'legacy-cancelled-application',
      '{"mode":"phone","notes":"Call the office","scheduledAt":"2027-03-03T02:00:00.000Z"}'::jsonb, NULL),
    (901, 'application.interview_cancel', 'application', 921, 'legacy-cancelled-application', NULL, 'The posting is no longer available.');
`;

const legacyHistory = `
  SELECT concat_ws('|', action, entity_type, entity_id, entity_slug, coalesce(reason, ''))
    FROM audit_logs WHERE entity_id IN (920, 921) ORDER BY id;
  SELECT concat_ws('|', id, slug, student_id, posting_id, status) FROM applications WHERE id IN (920, 921) ORDER BY id;
`;

describe("interview rounds migration", () => {
  const base = databaseUrl();
  const name = `catalyst_test_interviews_${randomUUID().replaceAll("-", "")}`;
  const url = guardTestDatabase(urlForDatabase(base, name));
  let before = "";

  beforeAll(() => {
    const earlierMigrations = readdirSync(migrationRoot)
      .filter((entry) => /^\d/u.test(entry) && entry < migrationName)
      .toSorted();

    psql(base, ["-c", `CREATE DATABASE "${name}"`]);
    psql(url, [...earlierMigrations.flatMap(migrationArgs), "-c", legacyRows]);
    before = psql(url, ["-c", legacyHistory]);
  }, 60_000);

  afterAll(() => {
    psql(base, ["-c", `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`]);
  }, 60_000);

  it("backfills legacy interviews and enforces interview constraints", () => {
    psql(url, migrationArgs(migrationName));

    assert.strictEqual(psql(url, ["-c", legacyHistory]), before);

    assert.strictEqual(
      psql(url, [
        "-c",
        `
        SELECT concat_ws(
          '|',
          application_id,
          round_number,
          mode,
          duration_minutes,
          original_duration_minutes,
          instructions,
          to_char(starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
          (rsvp_at IS NOT NULL),
          coalesce(cancel_kind::text, ''),
          coalesce(cancel_reason, '')
        )
        FROM interview_rounds
        ORDER BY application_id
      `,
      ]),
      [
        "920|1|video|30|30|Bring a portfolio|2027-03-02T01:00:00Z|t||",
        "921|1|phone|30|30|Call the office|2027-03-03T02:00:00Z|f|representative|The posting is no longer available.",
      ].join("\n")
    );

    assert.throws(
      () =>
        psql(url, [
          "-c",
          `
          INSERT INTO interview_rounds (
            slug, application_id, round_number, mode, starts_at,
            duration_minutes, original_starts_at, original_duration_minutes
          ) VALUES (
            'bad-duration', 920, 2, 'onsite', '2027-03-04T01:00:00Z',
            1, '2027-03-04T01:00:00Z', 30
          )
        `,
        ]),
      /interview_rounds_duration_check/u
    );

    psql(url, [
      "-c",
      `
      INSERT INTO interview_reschedule_requests (
        slug, interview_id, application_id, requested_by_role, reason, status
      )
      SELECT 'open-one', id, 920, 'student', 'First reason', 'pending'
      FROM interview_rounds WHERE application_id = 920
    `,
    ]);

    assert.throws(
      () =>
        psql(url, [
          "-c",
          `
          INSERT INTO interview_reschedule_requests (
            slug, interview_id, application_id, requested_by_role, reason, status
          )
          SELECT 'open-two', id, 920, 'student', 'Second reason', 'alternative_proposed'
          FROM interview_rounds WHERE application_id = 920
        `,
        ]),
      /uq_open_interview_reschedule/u
    );

    psql(url, [
      "-c",
      `
      UPDATE interview_reschedule_requests
      SET status = 'declined', decided_at = now()
      WHERE slug = 'open-one';
      INSERT INTO interview_reschedule_requests (
        slug, interview_id, application_id, requested_by_role, reason, status
      )
      SELECT 'open-closed-one', id, 920, 'student', 'Second reason', 'pending'
      FROM interview_rounds WHERE application_id = 920
    `,
    ]);
  });
});
