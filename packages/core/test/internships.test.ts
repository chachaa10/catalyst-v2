import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  closePosting,
  createPosting,
  listPostings,
  publishPosting,
  reopenPosting,
  updatePosting,
} from "../src/modules/internships/internships.public";
import type { PostingFormPayload } from "../src/modules/internships/internships.public";
import { withTestDatabase } from "./harness/database";
import type { TestSuite } from "./harness/database";
import { seedMinimum } from "./harness/fixtures";
import type { MinimumSeed } from "./harness/fixtures";
import {
  approveRecruitment,
  seedRecruitment,
} from "./harness/recruitment-fixtures";
import type { RecruitmentSeed } from "./harness/recruitment-fixtures";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const messageOf = <A, E extends { message: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.message,
      onSuccess: () => "done",
    })
  );

/** The dates sit ahead of the run, so the deadline is always in the future. */
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

const form = (
  programId: string,
  overrides: Partial<PostingFormPayload> = {}
): PostingFormPayload => ({
  applicationDeadline: inDays(7),
  conditions: null,
  description: "Assist the site engineer with daily inspection records.",
  endsAt: inDays(90),
  location: "Cebu City",
  programId,
  slots: 2,
  startsAt: inDays(14),
  title: "Site intern",
  workMode: "onsite",
  ...overrides,
});

interface PostingSeed {
  readonly recruitment: RecruitmentSeed;
  readonly school: MinimumSeed;
}

const seedPosting = async (
  suite: TestSuite,
  options: { approved?: boolean } = {}
): Promise<PostingSeed> => {
  const { db } = suite;
  const school = await seedMinimum(db);
  const recruitment = await seedRecruitment(db);
  if (options.approved !== false) {
    await approveRecruitment(db, recruitment);
  }
  return { recruitment, school };
};

const createDraft = (school: MinimumSeed, recruitment: RecruitmentSeed) =>
  createPosting({
    actor: recruitment.employerActor,
    input: form(school.programId),
  });

describe("posting lifecycle", () => {
  it("creates a draft without a recruitment approval", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { recruitment, school } = await seedPosting(suite, {
        approved: false,
      });

      const posting = await run(createDraft(school, recruitment));

      expect(posting.status).toBe("draft");
      expect(posting.termId).toBe(school.termId);
      expect(posting.companyId).toBe(recruitment.companyId);
      const audits = await db.auditEvent.findMany({
        where: { action: "posting.create", targetId: posting.id },
      });
      expect(audits).toHaveLength(1);
      expect(audits[0]?.outcome).toBe("done");
    }));

  it("blocks a publication until the two recruitment checks pass", () =>
    withTestDatabase(async (suite) => {
      const { run } = suite;
      const { recruitment, school } = await seedPosting(suite, {
        approved: false,
      });
      const posting = await run(createDraft(school, recruitment));

      const outcome = await run(
        messageOf(
          publishPosting({
            actor: recruitment.employerActor,
            postingId: posting.id,
          })
        )
      );

      expect(outcome).toBe(
        "The Company Auditor has not seen the company registration evidence."
      );
    }));

  it("publishes after both checks pass", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { recruitment, school } = await seedPosting(suite);
      const posting = await run(createDraft(school, recruitment));

      const published = await run(
        publishPosting({
          actor: recruitment.employerActor,
          postingId: posting.id,
        })
      );

      expect(published.status).toBe("published");
      expect(published.publishedAt).not.toBeNull();
      const row = await db.posting.findUniqueOrThrow({
        where: { id: posting.id },
      });
      expect(row.status).toBe("published");
      const audits = await db.auditEvent.findMany({
        where: { action: "posting.publish", targetId: posting.id },
      });
      expect(audits).toHaveLength(1);
    }));

  it("blocks an edit after the first application", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { recruitment, school } = await seedPosting(suite);
      const posting = await run(createDraft(school, recruitment));
      const profile = await db.studentProfile.create({
        data: {
          firstName: "Sam",
          lastName: "Student",
          programId: school.programId,
          studentId: "12345678",
          yearLevel: 3,
        },
        select: { id: true },
      });
      const resume = await db.document.create({
        data: {
          declaredType: "application/pdf",
          fileName: "resume.pdf",
          ownerId: profile.id,
          ownerType: "student_profile",
          sizeBytes: 2048,
          storageKey: "posting-test-resume",
          type: "resume",
          uploadedById: recruitment.employerActor.userId,
        },
        select: { id: true },
      });
      await db.application.create({
        data: {
          consentAt: new Date("2026-07-01T00:00:00.000Z"),
          postingId: posting.id,
          profileId: profile.id,
          resumeDocumentId: resume.id,
        },
      });

      const outcome = await run(
        codeOf(
          updatePosting({
            actor: recruitment.employerActor,
            input: form(school.programId, { title: "Site intern two" }),
            postingId: posting.id,
          })
        )
      );

      expect(outcome).toBe("CONFLICT");
      const row = await db.posting.findUniqueOrThrow({
        where: { id: posting.id },
      });
      expect(row.title).toBe("Site intern");
    }));

  it("closes with a reason and reopens before the deadline", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { recruitment, school } = await seedPosting(suite);
      const posting = await run(createDraft(school, recruitment));
      await run(
        publishPosting({
          actor: recruitment.employerActor,
          postingId: posting.id,
        })
      );

      const noReason = await run(
        codeOf(
          closePosting({
            actor: recruitment.employerActor,
            postingId: posting.id,
            reason: "  no  ",
          })
        )
      );
      expect(noReason).toBe("VALIDATION");

      const closed = await run(
        closePosting({
          actor: recruitment.employerActor,
          postingId: posting.id,
          reason: "The site work moved to the next term.",
        })
      );
      expect(closed.status).toBe("closed");

      const reopened = await run(
        reopenPosting({
          actor: recruitment.employerActor,
          postingId: posting.id,
        })
      );
      expect(reopened.status).toBe("published");
      const row = await db.posting.findUniqueOrThrow({
        where: { id: posting.id },
      });
      expect(row.closedAt).toBeNull();
      expect(row.closeReason).toBeNull();
      const audits = await db.auditEvent.findMany({
        orderBy: { createdAt: "asc" },
        select: { action: true, reason: true },
        where: { targetId: posting.id, action: { startsWith: "posting." } },
      });
      expect(audits.map((entry) => entry.action)).toEqual([
        "posting.create",
        "posting.publish",
        "posting.close",
        "posting.reopen",
      ]);
      expect(audits[2]?.reason).toBe("The site work moved to the next term.");
    }));

  it("refuses a deadline after the start date", () =>
    withTestDatabase(async (suite) => {
      const { run } = suite;
      const { recruitment, school } = await seedPosting(suite);

      const outcome = await run(
        codeOf(
          createPosting({
            actor: recruitment.employerActor,
            input: form(school.programId, {
              applicationDeadline: inDays(30),
              startsAt: inDays(14),
            }),
          })
        )
      );

      expect(outcome).toBe("VALIDATION");
    }));

  it("denies a posting write to a role without the grant", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { school } = await seedPosting(suite);

      const outcome = await run(
        codeOf(
          createPosting({
            actor: school.auditorActor,
            input: form(school.programId),
          })
        )
      );

      expect(outcome).toBe("FORBIDDEN");
      const denied = await db.auditEvent.findMany({
        where: { actorId: school.auditorActor.userId, outcome: "denied" },
      });
      expect(denied).toHaveLength(1);
      expect(denied[0]?.action).toBe("posting.create");
    }));
});

describe("posting reads", () => {
  it("shows a student the published postings of the own program", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { recruitment, school } = await seedPosting(suite);
      const draft = await run(createDraft(school, recruitment));
      const published = await run(createDraft(school, recruitment));
      await run(
        publishPosting({
          actor: recruitment.employerActor,
          postingId: published.id,
        })
      );
      const student = await seedStudent(db, school);

      const rows = await run(
        listPostings({ actor: student.actor, search: "" })
      );

      expect(rows.map((row) => row.id)).toEqual([published.id]);
      expect(rows.map((row) => row.id)).not.toContain(draft.id);
    }));

  it("keeps a suspended company out of the student list", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { recruitment, school } = await seedPosting(suite);
      const posting = await run(createDraft(school, recruitment));
      await run(
        publishPosting({
          actor: recruitment.employerActor,
          postingId: posting.id,
        })
      );
      const student = await seedStudent(db, school);
      await db.company.update({
        data: { status: "suspended" },
        where: { id: recruitment.companyId },
      });

      const rows = await run(
        listPostings({ actor: student.actor, search: "" })
      );

      expect(rows).toHaveLength(0);
    }));

  it("shows the employer its own postings only", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { recruitment, school } = await seedPosting(suite);
      await run(createDraft(school, recruitment));
      const other = await seedRecruitment(db);
      await approveRecruitment(db, other);
      await run(createDraft(school, other));

      const own = await run(
        listPostings({ actor: recruitment.employerActor, search: "" })
      );

      expect(own).toHaveLength(1);
      expect(own[0]?.companyId).toBe(recruitment.companyId);
    }));
});

const seedStudent = async (db: TestSuite["db"], school: MinimumSeed) => {
  const userId = `student-${Math.random().toString(36).slice(2, 10)}`;
  await db.user.create({
    data: {
      email: `${userId}@test.local`,
      emailVerified: true,
      id: userId,
      name: "Sam Student",
      state: "active",
    },
  });
  const assignment = await db.userRoleAssignment.create({
    data: {
      grantedBy: userId,
      role: "STUDENT",
      scopeId: school.programId,
      scopeType: "PROGRAM",
      userId,
    },
  });
  await db.studentProfile.create({
    data: {
      firstName: "Sam",
      lastName: "Student",
      programId: school.programId,
      studentId: String(Math.trunc(Math.random() * 90_000_000) + 10_000_000),
      userId,
      yearLevel: 3,
    },
  });
  return {
    actor: {
      assignmentId: assignment.id,
      role: "student" as const,
      scopeId: school.programId,
      scopeType: "program" as const,
      userId,
    },
    userId,
  };
};
