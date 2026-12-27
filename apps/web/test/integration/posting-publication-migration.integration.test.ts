import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import {
  databaseUrl,
  guardTestDatabase,
  repositoryRoot,
  urlForDatabase,
} from "./env";

const migrationName = "20261229000000_branch_publication_141";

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
  VALUES (904, 903, 'Manila'), (905, 903, 'Cebu'), (906, 903, ' CEBU ');
  INSERT INTO postings (
    id, slug, company_id, created_by_id, position_title, description, location, work_arrangement,
    allowance_centavos, available_slots, deadline, status, published_at
  ) VALUES
    (910, 'known', 903, 901, 'Known workplace', 'Authored description', ' manila ', 'onsite', 50000, 3, '2027-04-01', 'published', '2027-03-01T12:00:00Z'),
    (911, 'ambiguous', 903, 901, 'Ambiguous workplace', 'Authored description', 'Cebu', 'onsite', 0, 2, '2027-04-01', 'published', '2027-03-01T12:00:00Z'),
    (912, 'unknown', 903, 901, 'Unknown workplace', 'Authored description', 'Manila or Cebu', 'onsite', NULL, 2, '2027-04-01', 'published', '2027-03-01T12:00:00Z'),
    (913, 'private', 903, 901, 'Private draft', 'Authored description', 'Manila', 'onsite', NULL, 2, '2027-04-01', 'draft', NULL);
  INSERT INTO applications (id, slug, student_id, posting_id)
    VALUES (920, 'legacy-application', 902, 911);
  INSERT INTO offers (id, slug, application_id, offered_by_id, sender_note)
    VALUES (921, 'legacy-offer', 920, 901, 'Original offer terms');
  INSERT INTO student_bookmarks (student_id, posting_id) VALUES (902, 910);
  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, reason)
    VALUES (901, 'posting.publish', 'posting', 911, 'Original audit history');
`;

const legacyHistory = `
  SELECT concat_ws('|', p.id, p.slug, p.status, p.location, p.description, p.published_at, p.allowance_centavos)
    FROM postings p WHERE p.company_id = 903 ORDER BY p.id;
  SELECT concat_ws('|', a.id, a.posting_id, o.id, o.offered_by_id, o.sender_note, log.reason)
    FROM applications a
    JOIN offers o ON o.application_id = a.id
    JOIN audit_logs log ON log.entity_id = a.posting_id
    WHERE a.id = 920;
  SELECT concat_ws('|', student_id, posting_id) FROM student_bookmarks WHERE student_id = 902;
`;

describe("branch publication migration", () => {
  const base = databaseUrl();
  const name = `catalyst_test_publication_${randomUUID().replaceAll("-", "")}`;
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
  });

  it("preserves populated posting history and maps only unique registered workplaces", () => {
    psql(url, migrationArgs(migrationName));

    expect(psql(url, ["-c", legacyHistory])).toBe(before);
    expect(
      psql(url, [
        "-c",
        `
        SELECT concat_ws('|', posting_id, location_id, target)
        FROM posting_branches WHERE company_id = 903 ORDER BY posting_id
      `,
      ])
    ).toBe("910|904|3");
    expect(
      psql(url, [
        "-c",
        `
        SELECT concat_ws('|', slug, coalesce(allowance_category::text, 'unresolved'))
        FROM postings WHERE company_id = 903 ORDER BY id
      `,
      ])
    ).toBe(
      "known|with_allowance\nambiguous|without_allowance\nunknown|unresolved\nprivate|unresolved"
    );
    expect(() =>
      psql(url, [
        "-c",
        "UPDATE posting_branches SET target = 4 WHERE posting_id = 910",
      ])
    ).toThrow("Published workplace assignments and targets are immutable");
  });
});
