import type { Database } from "@db/index";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const attempt = async <A>(db: Database, body: () => Promise<A>) => {
  await db.execute(db.raw.sql`SAVEPOINT rel01_attempt`.affectedCount().build());

  let message: string | undefined;

  try {
    await body();
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  } finally {
    await db.execute(
      db.raw.sql`ROLLBACK TO SAVEPOINT rel01_attempt`.affectedCount().build()
    );
    await db.execute(
      db.raw.sql`RELEASE SAVEPOINT rel01_attempt`.affectedCount().build()
    );
  }

  return message;
};

const expectAccepted = async <A>(db: Database, body: () => Promise<A>) => {
  await expect(attempt(db, body)).resolves.toBeUndefined();
};

const expectRejected = async <A>(
  db: Database,
  body: () => Promise<A>,
  expected: string
) => {
  await expect(attempt(db, body)).resolves.toContain(expected);
};

const seedFixture = async (db: Database, prefix: string) => {
  const { institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const student = await db.orm.public.User.create({
    email: `${prefix}-student@test.local`,
    givenName: "Sam",
    institutionId: institution,
    name: "Sam Student",
    role: "student",
    slug: `${prefix}-student`,
    status: "active",
    surname: "Student",
  });

  const employer = await db.orm.public.User.create({
    email: `${prefix}-employer@test.local`,
    givenName: "Evan",
    institutionId: institution,
    name: "Evan Employer",
    role: "company_representative",
    slug: `${prefix}-employer`,
    status: "active",
    surname: "Employer",
  });

  const company = await db.orm.public.Company.create({
    address: "Cebu City",
    contactEmail: `${prefix}@test.local`,
    contactPhone: "032-123-4567",
    employerUserId: employer.id,
    industry: "Information Technology",
    institutionId: institution,
    registeredName: `${prefix} Company`,
    slug: `${prefix}-company`,
    source: "employer_registered",
    status: "verified",
  });

  const location = await db.orm.public.CompanyBranch.create({
    address: "Cebu City Branch",
    companyId: company.id,
  });

  const posting = await db.orm.public.Posting.create({
    availableSlots: 2,
    companyId: company.id,
    createdById: employer.id,
    deadline: "2027-01-31",
    description: "Database invariant verification posting",
    location: "Cebu City Branch",
    positionTitle: "OJT Developer",
    slug: `${prefix}-posting`,
    status: "draft",
    workArrangement: "onsite",
  });

  const application = await db.orm.public.Application.create({
    postingId: posting.id,
    slug: `${prefix}-application`,
    studentId: student.id,
  });

  return { application, company, location, posting, student };
};

describe("REL-01 database invariants", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("enforces application_drafts_step_check", async () => {
    await withTestDatabase(async ({ db }) => {
      const { posting, student } = await seedFixture(db, "rel01-draft");

      const catalog = await db.query(
        db.raw.sql`
          SELECT conname, pg_get_constraintdef(oid) AS definition
          FROM pg_constraint
          WHERE conname = 'application_drafts_step_check' AND contype = 'c'
        `
          .returnsRow({ conname: "pg/text@1", definition: "pg/text@1" })
          .build()
      );

      expect(catalog).toStrictEqual([
        {
          conname: "application_drafts_step_check",
          definition: "CHECK (((step >= 1) AND (step <= 3)))",
        },
      ]);

      await expectAccepted(db, async () => {
        await db.orm.public.ApplicationDraft.create({
          postingId: posting.id,
          step: 1,
          studentId: student.id,
        });
      });
      await expectAccepted(db, async () => {
        await db.orm.public.ApplicationDraft.create({
          postingId: posting.id,
          step: 2,
          studentId: student.id,
        });
      });
      await expectAccepted(db, async () => {
        await db.orm.public.ApplicationDraft.create({
          postingId: posting.id,
          step: 3,
          studentId: student.id,
        });
      });

      await expectRejected(
        db,
        async () => {
          await db.orm.public.ApplicationDraft.create({
            postingId: posting.id,
            step: 0,
            studentId: student.id,
          });
        },
        "application_drafts_step_check"
      );
      await expectRejected(
        db,
        async () => {
          await db.orm.public.ApplicationDraft.create({
            postingId: posting.id,
            step: 4,
            studentId: student.id,
          });
        },
        "application_drafts_step_check"
      );

      const draft = await db.orm.public.ApplicationDraft.create({
        postingId: posting.id,
        step: 3,
        studentId: student.id,
      });

      await expectRejected(
        db,
        async () => {
          await db.orm.public.ApplicationDraft.where({
            id: draft.id,
          }).updateFirst({
            step: 4,
          });
        },
        "application_drafts_step_check"
      );
    });
  });

  it("enforces interview_rounds_duration_check", async () => {
    await withTestDatabase(async ({ db }) => {
      const { application } = await seedFixture(db, "rel01-interview");

      const catalog = await db.query(
        db.raw.sql`
          SELECT conname, pg_get_constraintdef(oid) AS definition
          FROM pg_constraint
          WHERE conname = 'interview_rounds_duration_check' AND contype = 'c'
        `
          .returnsRow({ conname: "pg/text@1", definition: "pg/text@1" })
          .build()
      );

      expect(catalog).toStrictEqual([
        {
          conname: "interview_rounds_duration_check",
          definition:
            "CHECK (((duration_minutes >= 5) AND (duration_minutes <= 480)))",
        },
      ]);

      const startsAt = new Date("2027-02-01T10:00:00.000Z");

      const roundInput = (slug: string, durationMinutes: number) => ({
        applicationId: application.id,
        durationMinutes,
        mode: "onsite" as const,
        originalDurationMinutes: 30,
        originalStartsAt: startsAt,
        roundNumber: 1,
        slug,
        startsAt,
      });

      await expectAccepted(db, async () => {
        await db.orm.public.InterviewRound.create(
          roundInput("rel01-round-5", 5)
        );
      });
      await expectAccepted(db, async () => {
        await db.orm.public.InterviewRound.create(
          roundInput("rel01-round-480", 480)
        );
      });

      await expectRejected(
        db,
        async () => {
          await db.orm.public.InterviewRound.create(
            roundInput("rel01-round-4", 4)
          );
        },
        "interview_rounds_duration_check"
      );
      await expectRejected(
        db,
        async () => {
          await db.orm.public.InterviewRound.create(
            roundInput("rel01-round-481", 481)
          );
        },
        "interview_rounds_duration_check"
      );

      const round = await db.orm.public.InterviewRound.create(
        roundInput("rel01-round-valid", 30)
      );

      await expectRejected(
        db,
        async () => {
          await db.orm.public.InterviewRound.where({
            id: round.id,
          }).updateFirst({
            durationMinutes: 481,
          });
        },
        "interview_rounds_duration_check"
      );
    });
  });

  it("freezes workplace assignments and targets after publication", async () => {
    await withTestDatabase(async ({ db }) => {
      const { company, location, posting } = await seedFixture(
        db,
        "rel01-freeze"
      );

      const trigger = await db.query(
        db.raw.sql`
          SELECT tgname, pg_get_triggerdef(oid) AS definition
          FROM pg_trigger
          WHERE tgname = 'posting_branches_freeze_after_publication' AND NOT tgisinternal
        `
          .returnsRow({ tgname: "pg/text@1", definition: "pg/text@1" })
          .build()
      );

      expect(trigger).toHaveLength(1);
      expect(trigger[0]?.definition).toContain(
        "BEFORE INSERT OR DELETE OR UPDATE OF posting_id, company_id, location_id, target"
      );
      expect(trigger[0]?.definition).toContain(
        "EXECUTE FUNCTION require_unpublished_posting_branch()"
      );

      const secondLocation = await db.orm.public.CompanyBranch.create({
        address: "Mandaue City Branch",
        companyId: company.id,
      });

      const branch = await db.orm.public.PostingBranch.create({
        companyId: company.id,
        locationId: location.id,
        postingId: posting.id,
        target: 2,
      });

      await db.orm.public.PostingBranch.where({ id: branch.id }).updateFirst({
        target: 3,
      });

      await db.orm.public.Posting.where({ id: posting.id }).updateFirst({
        publishedAt: new Date(),
        status: "published",
      });

      const expected =
        "Published workplace assignments and targets are immutable";

      await expectRejected(
        db,
        async () => {
          await db.orm.public.PostingBranch.create({
            companyId: company.id,
            locationId: secondLocation.id,
            postingId: posting.id,
            target: 1,
          });
        },
        expected
      );
      await expectRejected(
        db,
        async () => {
          await db.orm.public.PostingBranch.where({
            id: branch.id,
          }).updateFirst({
            target: 4,
          });
        },
        expected
      );
      await expectRejected(
        db,
        async () => {
          await db.orm.public.PostingBranch.where({
            id: branch.id,
          }).updateFirst({
            locationId: secondLocation.id,
          });
        },
        expected
      );
      await expectRejected(
        db,
        async () => {
          await db.orm.public.PostingBranch.where({
            id: branch.id,
          }).deleteFirst();
        },
        expected
      );

      const unchanged = await db.orm.public.PostingBranch.where({
        id: branch.id,
      }).first();

      expect(unchanged?.target).toBe(3);
      expect(unchanged?.locationId).toBe(location.id);
    });
  });
});
