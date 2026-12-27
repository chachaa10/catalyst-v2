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

const migrationName = "20261229010000_application_attempts_144";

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
    (902, 'legacy-student', 'Test Student', 'student@example.test', 'Test', 'Student', 'student', 'active', 900);
  INSERT INTO companies (id, slug, institution_id, registered_name, industry, address, contact_email, contact_phone, source, status)
  VALUES (903, 'legacy-company', 900, 'Legacy Company', 'Technology', 'Manila', 'rep@example.test', '1234567', 'employer_registered', 'verified');
  INSERT INTO company_branches (id, company_id, address)
  VALUES (904, 903, 'Manila');
  INSERT INTO postings (
    id, slug, company_id, created_by_id, position_title, description, location, work_arrangement,
    available_slots, deadline, status, published_at
  ) VALUES
    (910, 'legacy-posting', 903, 901, 'Legacy Role', 'Existing published description', 'Manila', 'onsite', 2, '2027-04-01', 'published', '2027-03-01T12:00:00Z');
  INSERT INTO applications (id, slug, student_id, posting_id, status, cover_note)
    VALUES (920, 'legacy-application', 902, 910, 'submitted', 'Legacy message');
  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, entity_slug, reason)
    VALUES (902, 'application.submit', 'application', 920, 'legacy-application', 'Original application audit');
`;

const legacyHistory = `
  SELECT concat_ws('|', a.id, a.slug, a.student_id, a.posting_id, a.status, a.cover_note)
    FROM applications a WHERE a.id = 920;
  SELECT concat_ws('|', p.id, p.slug, p.status, p.description, p.published_at)
    FROM postings p WHERE p.id = 910;
  SELECT concat_ws('|', action, entity_type, entity_id, entity_slug, reason)
    FROM audit_logs WHERE entity_id = 920;
`;

describe("application attempts migration", () => {
  const base = databaseUrl();
  const name = `catalyst_test_attempts_${randomUUID().replaceAll("-", "")}`;
  const url = guardTestDatabase(urlForDatabase(base, name));
  let before = "";

  beforeAll(() => {
    const earlierMigrations = readdirSync(migrationRoot)
      .filter((entry) => /^\d/u.test(entry) && entry < migrationName)
      .toSorted();

    psql(base, ["-c", `CREATE DATABASE "${name}"`]);
    psql(url, [...earlierMigrations.flatMap(migrationArgs), "-c", legacyRows]);
    before = psql(url, ["-c", legacyHistory]);
  });

  afterAll(() => {
    psql(base, ["-c", `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`]);
  }, 60_000);

  it("preserves existing attempts and enforces private draft and ongoing attempt constraints", () => {
    psql(url, migrationArgs(migrationName));

    assert.strictEqual(psql(url, ["-c", legacyHistory]), before);
    assert.strictEqual(
      psql(url, [
        "-c",
        `
        SELECT concat_ws(
          '|',
          coalesce(branch_id::text, ''),
          coalesce(endorsement_file_id::text, ''),
          coalesce(acknowledged_at::text, ''),
          coalesce(terms_snapshot::text, ''),
          coalesce(documents_snapshot::text, '')
        )
        FROM applications WHERE id = 920
      `,
      ]),
      "||||"
    );

    assert.strictEqual(
      psql(url, [
        "-c",
        `
        INSERT INTO application_drafts (student_id, posting_id, step, requirement_files)
        VALUES (902, 910, 2, '{"portfolio":"file-slug"}')
        RETURNING concat_ws('|', student_id, posting_id, step, requirement_files->>'portfolio')
      `,
      ]),
      "902|910|2|file-slug"
    );

    assert.throws(
      () =>
        psql(url, [
          "-c",
          "INSERT INTO application_drafts (student_id, posting_id) VALUES (902, 910)",
        ]),
      /uq_application_draft_student_posting/u
    );
    psql(url, ["-c", "DELETE FROM application_drafts WHERE student_id = 902"]);
    assert.throws(
      () =>
        psql(url, [
          "-c",
          "INSERT INTO application_drafts (student_id, posting_id, step) VALUES (902, 910, 4)",
        ]),
      /application_drafts_step_check/u
    );
    assert.throws(
      () =>
        psql(url, [
          "-c",
          "INSERT INTO applications (slug, student_id, posting_id, status) VALUES ('duplicate-attempt', 902, 910, 'submitted')",
        ]),
      /uq_one_ongoing_application/u
    );
  });
});
