import { auditForTarget } from "@catalyst-v2/core/audit";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  clearanceDecisionSchema,
  decideClearance,
  decideClearanceSchema,
} from "@catalyst-v2/core/placements";
import type { Database } from "@catalyst-v2/db";
import { Effect, Predicate, Result, Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { mapModuleFailure } from "@/lib/server/module-error-mapping.server";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const outcomeOf = Effect.fn("test.outcomeOf")(function* outcomeOf<A, E, R>(
  effect: Effect.Effect<A, E, R>
) {
  return yield* effect.pipe(
    Effect.match({
      onFailure: (error) => {
        const moduleFailure = mapModuleFailure(error);

        if (moduleFailure !== null) {
          return { code: moduleFailure.code, message: moduleFailure.message };
        }

        const code =
          Predicate.isObject(error) &&
          "code" in error &&
          Predicate.isString(error.code)
            ? error.code
            : "UNKNOWN";

        const message =
          Predicate.isObject(error) &&
          "message" in error &&
          Predicate.isString(error.message)
            ? error.message
            : "";

        return { code, message };
      },
      onSuccess: () => ({ code: "ok", message: "" }),
    })
  );
});

interface Fixture {
  readonly adviserActor: Actor;
  readonly adminActor: Actor;
  readonly clearanceId: string;
  readonly studentActor: Actor;
}

const seedClearance = async (db: Database) => {
  const { actor: adminActor, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const term = await db.academicTerm.create({
    data: {
      academicYear: "2026-2027",
      code: "2026-1",
      endDate: new Date("2026-12-18"),
      institutionId: institution,
      name: "2026-2027 First Semester",
      semester: "first",
      slug: "2026-1-clearance",
      startDate: new Date("2026-08-16"),
      status: "active",
    },
  });

  const program = await db.program.create({
    data: {
      abbreviation: "BSIT",
      institutionId: institution,
      name: "BS Information Technology",
      ojtStartYear: 3,
      requiredHoursDefault: 300,
      slug: "bsit-clearance",
      totalYearLevels: 4,
    },
  });

  const section = await db.section.create({
    data: {
      generatedName: "BSIT 3-A",
      programId: program.id,
      sectionIdentifier: "A",
      slug: "bsit-3a-clearance",
      termId: term.id,
      yearLevel: 3,
    },
  });

  const company = await db.company.create({
    data: {
      address: "Cebu City",
      contactEmail: "hr@clearance.test",
      contactPhone: "032-123-4567",
      industry: "Information Technology",
      institutionId: institution,
      registeredName: "Clearance Company",
      slug: "clearance-company",
      source: "employer_registered",
      status: "verified",
    },
  });

  const adviser = await db.user.create({
    data: {
      email: "adviser-clearance@test.local",
      givenName: "Ada",
      institutionId: institution,
      name: "Ada Adviser",
      role: "adviser",
      slug: "adviser-clearance",
      status: "active",
      surname: "Adviser",
    },
  });

  const student = await db.user.create({
    data: {
      email: "student-clearance@test.local",
      givenName: "Sam",
      institutionId: institution,
      name: "Sam Student",
      role: "student",
      slug: "student-clearance",
      status: "active",
      surname: "Student",
    },
  });

  await db.studentProfile.create({
    data: { studentId: "20260099", userId: student.id },
  });

  const enrollment = await db.enrollment.create({
    data: {
      programId: program.id,
      sectionId: section.id,
      slug: "enrollment-clearance",
      studentId: student.id,
      termId: term.id,
      yearLevel: 3,
    },
  });

  await db.adviserAssignment.create({
    data: {
      adviserId: adviser.id,
      assignedById: BigInt(adminActor.userId),
      programId: program.id,
      sectionId: section.id,
      slug: "assignment-clearance",
      termId: term.id,
    },
  });

  const placement = await db.placement.create({
    data: {
      adviserId: adviser.id,
      companyId: company.id,
      confirmedAt: new Date("2026-08-20T00:00:00.000Z"),
      enrollmentId: enrollment.id,
      officialStartDate: new Date("2026-08-17"),
      positionTitle: "OJT Intern",
      programId: program.id,
      requiredHoursSnapshot: 300,
      sectionId: section.id,
      slug: "placement-clearance",
      source: "internal",
      status: "active",
      studentId: student.id,
    },
  });

  const requirement = await db.requirement.create({
    data: {
      createdById: student.id,
      name: "Clearance folder",
      scopeProgramId: program.id,
      scopeSectionId: section.id,
      scopeTermId: term.id,
      slug: `clearance-folder-${placement.slug}`,
      stage: "pre_deployment",
    },
  });

  const file = await db.file.create({
    data: {
      mimeType: "application/pdf",
      originalFilename: "acceptance.pdf",
      scanStatus: "clean",
      sizeBytes: 2048n,
      slug: "clearance-acceptance",
      storageKey: "test/clearance-acceptance.pdf",
      uploadedById: student.id,
    },
  });

  const submission = await db.documentSubmission.create({
    data: {
      placementId: placement.id,
      requirementId: requirement.id,
      slug: `clearance-folder-${placement.slug}`,
      status: "submitted",
      studentId: student.id,
      submittedAt: new Date("2026-08-20T00:00:00.000Z"),
    },
  });

  await db.documentSubmissionVersion.create({
    data: {
      fileId: file.id,
      slug: "clearance-version-1",
      submissionId: submission.id,
      submissionNotes: "kind=company_acceptance&revision=1",
      uploadedById: student.id,
      versionNo: 1,
    },
  });

  return {
    adviserActor: {
      assignmentId: "assignment-clearance",
      role: "adviser",
      scopeId: institutionId,
      scopeType: "institution",
      userId: String(adviser.id),
    },
    adminActor,
    clearanceId: `clearance-folder-${placement.slug}`,
    studentActor: {
      assignmentId: student.slug,
      role: "student",
      scopeId: institutionId,
      scopeType: "institution",
      userId: String(student.id),
    },
  } satisfies Fixture;
};

type DecisionInput = Omit<Parameters<typeof decideClearance>[0], "actor">;

const decide = (actor: Actor, input: Partial<DecisionInput> = {}) =>
  decideClearance({
    clearanceId: "clearance-folder-placement-clearance",
    decision: "return",
    expectedRevision: 1,
    ...input,
    actor,
  });

describe("decideClearance through the placements facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("rejects an unknown decision at decode", () => {
    const payload = {
      clearanceId: "clearance-folder-placement-clearance",
      decision: "cleared",
      expectedRevision: "1",
    };

    expect(
      Result.isFailure(
        Schema.decodeUnknownResult(decideClearanceSchema)(payload)
      )
    ).toBeTruthy();
    expect(() =>
      Schema.decodeUnknownSync(decideClearanceSchema)(payload)
    ).toThrow(/Expected "clear" \| "return"/u);
    expect(() =>
      Schema.decodeUnknownSync(decideClearanceSchema)({
        ...payload,
        decision: "approve everything",
      })
    ).toThrow(/Expected "clear" \| "return"/u);
    expect(() =>
      Schema.decodeUnknownSync(clearanceDecisionSchema)("cleared")
    ).toThrow(/Expected "clear" \| "return"/u);
    expect(
      Schema.decodeSync(decideClearanceSchema)({
        ...payload,
        decision: "clear",
      }).decision
    ).toBe("clear");
  });

  it("clears a submitted folder and writes the clearance.clear audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const fixture = await seedClearance(db);

      const cleared = await run(
        decide(fixture.adviserActor, {
          decision: "clear",
          endsAt: "2026-09-30",
          startsAt: "2026-09-01",
          supervisorName: "Dana Supervisor",
        })
      );

      const trail = await run(
        auditForTarget({
          actor: fixture.adminActor,
          targetId: fixture.clearanceId,
          targetType: "document_submission",
        })
      );

      const stored = await db.documentSubmission.findUniqueOrThrow({
        where: { slug: fixture.clearanceId },
      });

      expect({
        audit: trail.map((row) => ({
          action: row.action,
          actorId: row.actorId,
          actorRole: row.actorRole,
          outcome: row.outcome,
          targetId: row.targetId,
          targetType: row.targetType,
        })),
        decision: cleared.latestDecision,
        status: stored.status,
      }).toStrictEqual({
        audit: [
          {
            action: "clearance.clear",
            actorId: fixture.adviserActor.userId,
            actorRole: "adviser",
            outcome: "done",
            targetId: fixture.clearanceId,
            targetType: "document_submission",
          },
        ],
        decision: "cleared",
        status: "approved",
      });

      const row = await db.auditLog.findUniqueOrThrow({
        where: { id: BigInt(trail[0]?.id ?? -1) },
      });

      expect({
        action: row.action,
        actorRole: row.actorRole,
        entitySlug: row.entitySlug,
        entityType: row.entityType,
        reason: row.reason,
      }).toStrictEqual({
        action: "clearance.clear",
        actorRole: "adviser",
        entitySlug: fixture.clearanceId,
        entityType: "document_submission",
        reason: null,
      });
    });
  });

  it("rejects a return reason shorter than five characters", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const fixture = await seedClearance(db);

      const outcome = await run(
        outcomeOf(decide(fixture.adviserActor, { reason: "abcd" }))
      );

      const stored = await db.documentSubmission.findUniqueOrThrow({
        where: { slug: fixture.clearanceId },
      });

      expect(outcome).toStrictEqual({
        code: "VALIDATION",
        message: "Write a reason with 5 characters or more.",
      });
      expect(stored.status).toBe("submitted");
    });
  });

  it("accepts a five-character return reason and writes the clearance.return audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const fixture = await seedClearance(db);

      const returned = await run(
        decide(fixture.adviserActor, { reason: "abcde" })
      );

      const trail = await run(
        auditForTarget({
          actor: fixture.adminActor,
          targetId: fixture.clearanceId,
          targetType: "document_submission",
        })
      );

      const stored = await db.documentSubmission.findUniqueOrThrow({
        where: { slug: fixture.clearanceId },
      });

      expect({
        audit: trail.map((row) => ({
          action: row.action,
          reason: row.reason,
          targetId: row.targetId,
          targetType: row.targetType,
        })),
        decision: returned.latestDecision,
        reason: returned.returnReason,
        status: stored.status,
      }).toStrictEqual({
        audit: [
          {
            action: "clearance.return",
            reason: "abcde",
            targetId: fixture.clearanceId,
            targetType: "document_submission",
          },
        ],
        decision: "returned",
        reason: "abcde",
        status: "needs_revision",
      });
    });
  });

  it("rejects a stale expectedRevision", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const fixture = await seedClearance(db);

      const outcome = await run(
        outcomeOf(
          decide(fixture.adviserActor, {
            expectedRevision: 2,
            reason: "Needs another copy",
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "CONFLICT",
        message: "A newer copy arrived. Revision 1 waits for a check.",
      });
    });
  });

  it("rejects an end date that does not follow the start date on a clear", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const fixture = await seedClearance(db);

      const sameDate = await run(
        outcomeOf(
          decide(fixture.adviserActor, {
            decision: "clear",
            endsAt: "2026-09-01",
            startsAt: "2026-09-01",
            supervisorName: "Dana Supervisor",
          })
        )
      );

      const earlierEnd = await run(
        outcomeOf(
          decide(fixture.adviserActor, {
            decision: "clear",
            endsAt: "2026-08-31",
            startsAt: "2026-09-01",
            supervisorName: "Dana Supervisor",
          })
        )
      );

      expect([sameDate, earlierEnd]).toStrictEqual([
        {
          code: "VALIDATION",
          message: "The end date must follow the start date.",
        },
        {
          code: "VALIDATION",
          message: "The end date must follow the start date.",
        },
      ]);
    });
  });

  it("rejects a clear without a supervisor name", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const fixture = await seedClearance(db);

      const outcome = await run(
        outcomeOf(
          decide(fixture.adviserActor, {
            decision: "clear",
            endsAt: "2026-09-30",
            startsAt: "2026-09-01",
            supervisorName: "  ",
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "VALIDATION",
        message: "Enter the supervisor name from the acceptance form.",
      });
    });
  });

  it("refuses decision attempts by actors without the adviser assignment", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const fixture = await seedClearance(db);

      const otherAdviser = await db.user.create({
        data: {
          email: "adviser-outside-clearance@test.local",
          givenName: "Otto",
          institutionId: BigInt(fixture.adminActor.scopeId ?? 0n),
          name: "Otto Outsider",
          role: "adviser",
          slug: "adviser-outside-clearance",
          status: "active",
          surname: "Outsider",
        },
      });

      const student = await run(
        outcomeOf(decide(fixture.studentActor, { reason: "Not my folder" }))
      );

      const unassigned = await run(
        outcomeOf(
          decide(
            {
              assignmentId: otherAdviser.slug,
              role: "adviser",
              scopeId: fixture.adminActor.scopeId,
              scopeType: "institution",
              userId: String(otherAdviser.id),
            },
            { reason: "Not my folder" }
          )
        )
      );

      const stored = await db.documentSubmission.findUniqueOrThrow({
        where: { slug: fixture.clearanceId },
      });

      expect(student).toStrictEqual({
        code: "FORBIDDEN",
        message: "You do not have permission for this action.",
      });
      expect(unassigned).toStrictEqual({
        code: "NOT_FOUND",
        message: "Clearance folder not found.",
      });
      expect(stored.status).toBe("submitted");
    });
  });
});
