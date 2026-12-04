import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import {
  decideWar,
  listAdviserPlacements,
  listWarSubmissions,
  listWarWeeks,
  readAdviserPlacement,
  readPlacementProgress,
  reassignPlacementAdviser,
  submitSignedWar,
} from "@core/modules/placements/placements.public";
import type { Actor } from "@core/shared/actor";
import { withTestDatabase } from "@core/test/harness/database";
import type { TestSuite } from "@core/test/harness/database";
import { createActor } from "@core/test/harness/recruitment.fixture";
import {
  seedDocument,
  seedLivePlacement,
} from "@core/test/harness/workflow.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const target = 600;

const weekOne = (() => {
  const base = new Date(Date.now() - 30 * 86_400_000);

  const day = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate())
  );

  const weekday = (day.getUTCDay() + 6) % 7;

  return new Date(day.getTime() - weekday * 86_400_000).toISOString();
})();

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const signedFile = async (
  suite: TestSuite,
  input: { fileName: string; placementId: string; uploadedById: string }
) =>
  await seedDocument(suite.db, {
    fileName: input.fileName,
    ownerId: input.placementId,
    ownerType: "placement",
    type: "weekly_report",
    uploadedById: input.uploadedById,
  });

const submitWeek = async (
  suite: TestSuite,
  seed: Awaited<ReturnType<typeof seedLivePlacement>>,
  input: { fileName: string; hash: string }
) => {
  const file = await signedFile(suite, {
    fileName: input.fileName,
    placementId: seed.placementId,
    uploadedById: seed.student.userId,
  });

  return await suite.run(
    submitSignedWar({
      actor: seed.student,
      contentSha256: input.hash,
      documentId: file.id,
      weekStart: weekOne,
    })
  );
};

describe("reviewer handover", () => {
  it("keeps the placement and moves the access", async () => {
    await withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: target });

      const nextAdviser = await createActor(db, {
        name: "Nina Next",
        role: UserRole.ADVISER,
        scopeId: seed.institutionId,
        scopeType: RoleScope.INSTITUTION,
      });

      const war = await submitWeek(suite, seed, {
        fileName: "war-handover.pdf",
        hash: "6".repeat(64),
      });

      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 240,
          submissionId: war.id,
        })
      );

      const overview = await run(
        reassignPlacementAdviser({
          actor: seed.adminActor,
          adviserId: nextAdviser.userId,
          placementId: seed.placementId,
          reason: "The old adviser left the school.",
        })
      );

      const row = await db.placement.findUniqueOrThrow({
        select: { adviserId: true, id: true, status: true },
        where: { id: seed.placementId },
      });

      const audits = await db.auditEvent.findMany({
        select: { actorId: true, metadata: true, reason: true },
        where: { action: "placement.reassign", targetId: seed.placementId },
      });

      expect({
        adviserId: overview.adviserId,
        adviserName: overview.adviserName,
        audits,
        hours: overview.hours.recordedMinutes,
        id: overview.id,
        row,
        status: overview.status,
        studentName: overview.studentName,
      }).toStrictEqual({
        adviserId: nextAdviser.userId,
        adviserName: "Nina Next",
        audits: [
          {
            actorId: seed.adminActor.userId,
            metadata: {
              fromAdviserId: seed.adviserActor.userId,
              toAdviserId: nextAdviser.userId,
            },
            reason: "The old adviser left the school.",
          },
        ],
        hours: 240,
        id: seed.placementId,
        row: {
          adviserId: nextAdviser.userId,
          id: seed.placementId,
          status: "active",
        },
        status: "active",
        studentName: "Sam Student",
      });

      const denied = await Promise.all([
        run(listAdviserPlacements({ actor: seed.adviserActor })),
        run(
          codeOf(
            listWarWeeks({
              actor: seed.adviserActor,
              placementId: seed.placementId,
            })
          )
        ),
        run(
          codeOf(
            readAdviserPlacement({
              actor: seed.adviserActor,
              placementId: seed.placementId,
            })
          )
        ),
      ]);

      const rows = await run(listAdviserPlacements({ actor: nextAdviser }));

      const detail = await run(
        readAdviserPlacement({
          actor: nextAdviser,
          placementId: seed.placementId,
        })
      );

      const progress = await run(
        readPlacementProgress({
          actor: nextAdviser,
          placementId: seed.placementId,
        })
      );

      expect({
        denied,
        detail: {
          draftDays: detail.warWeeks[0]?.draftDays,
          status: detail.warWeeks[0]?.status,
          studentName: detail.placement.studentName,
          weeks: detail.warWeeks.length,
        },
        progress: progress.hours.recordedMinutes,
        rows: {
          hours: rows[0]?.hours.recordedMinutes,
          ids: rows.map((entry) => entry.id),
        },
      }).toStrictEqual({
        denied: [[], "NOT_FOUND", "NOT_FOUND"],
        detail: {
          draftDays: null,
          status: "recorded",
          studentName: "Sam Student",
          weeks: 1,
        },
        progress: 240,
        rows: {
          hours: 240,
          ids: [seed.placementId],
        },
      });
    });
  });

  it("refuses a stranger, an adviser caller, and a short reason", async () => {
    await withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: target });

      const outsider = await createActor(db, {
        name: "Outsider Adviser",
        role: UserRole.ADVISER,
        scopeId: "another-institution",
        scopeType: RoleScope.INSTITUTION,
      });

      const stranger = await run(
        codeOf(
          reassignPlacementAdviser({
            actor: seed.adminActor,
            adviserId: outsider.userId,
            placementId: seed.placementId,
            reason: "The old adviser left the school.",
          })
        )
      );

      const adviser = await run(
        codeOf(
          reassignPlacementAdviser({
            actor: seed.adviserActor,
            adviserId: outsider.userId,
            placementId: seed.placementId,
            reason: "The old adviser left the school.",
          })
        )
      );

      const shortReason = await run(
        codeOf(
          reassignPlacementAdviser({
            actor: seed.adminActor,
            adviserId: seed.sectionId,
            placementId: seed.placementId,
            reason: "  no  ",
          })
        )
      );

      expect(stranger).toBe("VALIDATION");
      expect(adviser).toBe("FORBIDDEN");
      expect(shortReason).toBe("VALIDATION");

      const row = await db.placement.findUniqueOrThrow({
        select: { adviserId: true },
        where: { id: seed.placementId },
      });

      expect(row.adviserId).toBe(seed.adviserActor.userId);
      await expect(
        db.auditEvent.count({
          where: { action: "placement.reassign" },
        })
      ).resolves.toBe(0);
    });
  });
});

describe("signed revision history", () => {
  it("shows revision 2 above revision 1 with its reason", async () => {
    await withTestDatabase(async (suite) => {
      const { run } = suite;
      const seed = await seedLivePlacement(suite.db, { targetMinutes: target });

      const first = await submitWeek(suite, seed, {
        fileName: "war-v1.pdf",
        hash: "7".repeat(64),
      });

      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 300,
          submissionId: first.id,
        })
      );
      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "return",
          reason: "The signed total is wrong. Get a fresh signature.",
          submissionId: first.id,
        })
      );

      const second = await submitWeek(suite, seed, {
        fileName: "war-v2.pdf",
        hash: "8".repeat(64),
      });

      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 360,
          submissionId: second.id,
        })
      );

      const rows = await run(
        listWarSubmissions({
          actor: seed.adviserActor,
          reportId: second.reportId,
        })
      );

      const noDraftDays: unknown = expect.not.arrayContaining(["draftDays"]);

      expect({
        first: {
          fileName: rows[0]?.signedFile?.fileName,
          keys: Object.keys(rows[0] ?? {}),
          recordedMinutes: rows[0]?.recordedMinutes,
          returnReason: rows[0]?.returnReason,
          status: rows[0]?.status,
        },
        revisions: rows.map((row) => row.revision),
        second: {
          fileName: rows[1]?.signedFile?.fileName,
          recordedMinutes: rows[1]?.recordedMinutes,
          returnReason: rows[1]?.returnReason,
          status: rows[1]?.status,
        },
      }).toStrictEqual({
        first: {
          fileName: "war-v2.pdf",
          keys: noDraftDays,
          recordedMinutes: 360,
          returnReason: null,
          status: "recorded",
        },
        revisions: [2, 1],
        second: {
          fileName: "war-v1.pdf",
          recordedMinutes: null,
          returnReason: "The signed total is wrong. Get a fresh signature.",
          status: "returned",
        },
      });

      const ownRows = await run(
        listWarSubmissions({ actor: seed.student, reportId: second.reportId })
      );

      expect(ownRows.map((row) => row.revision)).toStrictEqual([2, 1]);
    });
  });

  it("refuses an auditor, an employer, and another student", async () => {
    await withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: target });

      const war = await submitWeek(suite, seed, {
        fileName: "war-refused.pdf",
        hash: "9".repeat(64),
      });

      const auditor = await createActor(db, {
        name: "Ada Auditor",
        role: UserRole.AUDITOR,
        scopeId: seed.institutionId,
        scopeType: RoleScope.INSTITUTION,
      });

      const employer = await createActor(db, {
        name: "Eve Employer",
        role: UserRole.EMPLOYER,
        scopeId: seed.companyId,
        scopeType: RoleScope.COMPANY,
      });

      const strangerId = `stranger-${Math.random().toString(36).slice(2, 8)}`;
      await db.user.create({
        data: {
          email: `${strangerId}@test.local`,
          emailVerified: true,
          id: strangerId,
          name: "Other Student",
          state: "active",
        },
      });
      await db.studentProfile.create({
        data: {
          email: `${strangerId}@test.local`,
          firstName: "Other",
          lastName: "Student",
          programId: seed.programId,
          studentId: "12345002",
          userId: strangerId,
          yearLevel: 4,
        },
      });

      const assignment = await db.userRoleAssignment.create({
        data: {
          grantedBy: strangerId,
          role: "STUDENT",
          scopeId: seed.programId,
          scopeType: "PROGRAM",
          userId: strangerId,
        },
        select: { id: true },
      });

      const otherStudent: Actor = {
        assignmentId: assignment.id,
        role: "student",
        scopeId: seed.programId,
        scopeType: "program",
        userId: strangerId,
      };

      const auditorRead = await run(
        codeOf(listWarSubmissions({ actor: auditor, reportId: war.reportId }))
      );

      const employerRead = await run(
        codeOf(listWarSubmissions({ actor: employer, reportId: war.reportId }))
      );

      const strangerRead = await run(
        codeOf(
          listWarSubmissions({ actor: otherStudent, reportId: war.reportId })
        )
      );

      expect(auditorRead).toBe("FORBIDDEN");
      expect(employerRead).toBe("FORBIDDEN");
      expect(strangerRead).toBe("NOT_FOUND");
    });
  });
});
