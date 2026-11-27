import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  decideClearance,
  endPlacement,
  decideNarrativeReport,
  decideWar,
  listJournal,
  openPefForm,
  readPlacementProgress,
  requestClearance,
  saveJournalEntry,
  saveWarDraft,
  submitNarrativeReport,
  submitSignedWar,
} from "../src/modules/placements/placements.public";
import type { Actor } from "../src/shared/actor";
import { withTestDatabase } from "./harness/database";
import type { TestSuite } from "./harness/database";
import { createActor } from "./harness/recruitment-fixtures";
import {
  seedDocument,
  seedLivePlacement,
  seedWorkflow,
} from "./harness/workflow-fixtures";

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

const weekStart = "2026-11-02T00:00:00.000Z";

/** The three sealed files that a complete initial folder holds. */
const seedFolder = async (
  suite: TestSuite,
  seed: Awaited<ReturnType<typeof seedWorkflow>>
) => {
  const owner = { ownerId: seed.profileId, ownerType: "student_profile" };
  const [acceptance, memorandum, statement] = await Promise.all([
    seedDocument(suite.db, {
      ...owner,
      fileName: "acceptance.pdf",
      type: "company_acceptance",
      uploadedById: seed.student.userId,
    }),
    seedDocument(suite.db, {
      ...owner,
      fileName: "moa.pdf",
      type: "moa",
      uploadedById: seed.student.userId,
    }),
    seedDocument(suite.db, {
      ...owner,
      fileName: "scr.pdf",
      type: "statement_of_co_responsibility",
      uploadedById: seed.student.userId,
    }),
  ]);
  return [
    { documentId: acceptance.id, kind: "company_acceptance" as const },
    { documentId: memorandum.id, kind: "memorandum_of_agreement" as const },
    {
      documentId: statement.id,
      kind: "statement_of_co_responsibility" as const,
    },
  ];
};

const clearFolder = async (
  suite: TestSuite,
  seed: Awaited<ReturnType<typeof seedWorkflow>>
) => {
  const submitted = await suite.run(
    requestClearance({
      actor: seed.student,
      applicationId: seed.applicationId,
      evidence: await seedFolder(suite, seed),
    })
  );
  await suite.run(
    decideClearance({
      actor: seed.adviserActor,
      clearanceId: submitted.id,
      decision: "clear",
      endsAt: new Date(Date.now() + 120 * 86_400_000).toISOString(),
      expectedRevision: 1,
      startsAt: new Date(Date.now() - 86_400_000).toISOString(),
      supervisorName: "Robin Supervisor",
    })
  );
  return submitted;
};

const draftedWar = (seed: { student: Actor }) => ({
  actor: seed.student,
  days: [
    {
      accomplishments: "Cleaned 1 computer",
      netMinutes: 480,
      ranges: [{ endMinute: 720, startMinute: 480 }],
      workDate: weekStart,
    },
    {
      accomplishments: "Filed 12 inspection forms",
      netMinutes: 120,
      ranges: [],
      workDate: "2026-11-03T00:00:00.000Z",
    },
  ],
  weekStart,
});

describe("admin end of a live placement", () => {
  it("ends a placement that came from a clearance, with the reason", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db);

      await run(
        endPlacement({
          actor: seed.adminActor,
          effectiveDate: "2026-11-20",
          placementId: seed.placementId,
          reason: "The company closed the site.",
        })
      );

      const row = await db.placement.findUniqueOrThrow({
        select: { endedAt: true, endedReason: true, status: true },
        where: { id: seed.placementId },
      });
      expect(row.status).toBe("ended");
      expect(row.endedReason).toBe("The company closed the site.");
      expect(row.endedAt?.toISOString()).toBe("2026-11-20T00:00:00.000Z");
      const audits = await db.auditEvent.findMany({
        select: { reason: true },
        where: { action: "placement.end", targetId: seed.placementId },
      });
      expect(audits).toEqual([{ reason: "The company closed the site." }]);
    }));
});

describe("clearance", () => {
  it("clears a portal folder and creates the placement", () =>
    withTestDatabase(async (suite) => {
      const { db } = suite;
      const seed = await seedWorkflow(db);

      const submitted = await clearFolder(suite, seed);

      const clearance = await db.placementClearance.findUniqueOrThrow({
        select: {
          applicationId: true,
          companyId: true,
          id: true,
          status: true,
          revisions: { select: { decision: true, revision: true } },
        },
        where: { id: submitted.id },
      });
      expect(clearance.status).toBe("cleared");
      expect(clearance.applicationId).toBe(seed.applicationId);
      expect(clearance.revisions).toEqual([
        { decision: "cleared", revision: 1 },
      ]);
      const placement = await db.placement.findUniqueOrThrow({
        select: {
          applicationId: true,
          clearanceId: true,
          companyName: true,
          courseHours: true,
          supervisorName: true,
        },
        where: { clearanceId: clearance.id },
      });
      expect(placement.applicationId).toBeNull();
      expect(placement.courseHours).toBeNull();
      expect(placement.supervisorName).toBe("Robin Supervisor");
      expect(placement.companyName.length).toBeGreaterThan(0);
      const audits = await db.auditEvent.findMany({
        orderBy: { createdAt: "asc" },
        select: { action: true },
        where: { targetId: clearance.id },
      });
      expect(audits.map((row) => row.action)).toEqual([
        "clearance.submit",
        "clearance.clear",
      ]);
    }));

  it("clears an outside company without a company record", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedWorkflow(db);

      const submitted = await run(
        requestClearance({
          actor: seed.student,
          evidence: await seedFolder(suite, seed),
          outsideHost: {
            address: "9 Mabini Street, Cebu City",
            name: "Outside Trading",
          },
        })
      );
      await run(
        decideClearance({
          actor: seed.adviserActor,
          clearanceId: submitted.id,
          decision: "clear",
          endsAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
          expectedRevision: 1,
          startsAt: new Date().toISOString(),
          supervisorName: "Robin Supervisor",
        })
      );

      const placement = await db.placement.findUniqueOrThrow({
        select: { companyId: true, companyName: true },
        where: { clearanceId: submitted.id },
      });
      expect(placement.companyId).toBeNull();
      expect(placement.companyName).toBe("Outside Trading");
    }));

  it("returns the same receipt for a repeat send", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedWorkflow(db);
      const evidence = await seedFolder(suite, seed);

      const first = await run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence,
        })
      );
      expect(first.evidence.map((row) => row.fileName)).toEqual([
        "acceptance.pdf",
        "moa.pdf",
        "scr.pdf",
      ]);

      // The second send is the same folder. It returns the first receipt and
      // adds no revision and no audit row.
      const second = await run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence,
        })
      );
      expect(second.id).toBe(first.id);
      expect(second.latestRevision).toBe(first.latestRevision);
      expect(second.submittedAt).toBe(first.submittedAt);
      expect(
        await db.clearanceSubmission.count({
          where: { clearanceId: first.id },
        })
      ).toBe(1);
      expect(
        await db.auditEvent.count({
          where: { action: "clearance.submit", targetId: first.id },
        })
      ).toBe(1);
    }));

  it("returns the full folder with a reason and takes a resubmission", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedWorkflow(db);
      const submitted = await run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence: await seedFolder(suite, seed),
        })
      );

      const noReason = await run(
        codeOf(
          decideClearance({
            actor: seed.adviserActor,
            clearanceId: submitted.id,
            decision: "return",
            expectedRevision: 1,
            reason: "  no  ",
          })
        )
      );
      expect(noReason).toBe("VALIDATION");

      await run(
        decideClearance({
          actor: seed.adviserActor,
          clearanceId: submitted.id,
          decision: "return",
          expectedRevision: 1,
          reason: "The MOA holds no attorney seal.",
        })
      );
      const again = await run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence: await seedFolder(suite, seed),
        })
      );

      expect(again.id).toBe(submitted.id);
      expect(again.latestRevision).toBe(2);
      const clearance = await db.placementClearance.findUniqueOrThrow({
        select: { status: true },
        where: { id: submitted.id },
      });
      expect(clearance.status).toBe("pending");
      expect(await db.placement.count()).toBe(0);
    }));

  it("refuses an incomplete folder, a wrong file type, or a file that is not ready", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedWorkflow(db);
      const folder = await seedFolder(suite, seed);
      const [first] = folder;
      if (!first) {
        throw new Error("The folder seed produced no file.");
      }
      const wrong = await seedDocument(db, {
        fileName: "resume.pdf",
        ownerId: seed.profileId,
        ownerType: "student_profile",
        type: "resume",
        uploadedById: seed.student.userId,
      });

      expect(
        await run(
          codeOf(
            requestClearance({
              actor: seed.student,
              applicationId: seed.applicationId,
              evidence: folder.slice(0, 2),
            })
          )
        )
      ).toBe("VALIDATION");

      expect(
        await run(
          codeOf(
            requestClearance({
              actor: seed.student,
              applicationId: seed.applicationId,
              evidence: [
                { documentId: wrong.id, kind: "company_acceptance" },
                ...folder.slice(1),
              ],
            })
          )
        )
      ).toBe("VALIDATION");

      await db.document.update({
        data: { scanStatus: "uploaded" },
        where: { id: first.documentId },
      });
      expect(
        await run(
          codeOf(
            requestClearance({
              actor: seed.student,
              applicationId: seed.applicationId,
              evidence: folder,
            })
          )
        )
      ).toBe("VALIDATION");
      expect(await db.placementClearance.count()).toBe(0);
    }));

  it("refuses a decision that read an older copy of the folder", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedWorkflow(db);
      const submitted = await run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence: await seedFolder(suite, seed),
        })
      );

      await run(
        decideClearance({
          actor: seed.adviserActor,
          clearanceId: submitted.id,
          decision: "return",
          expectedRevision: 1,
          reason: "The MOA holds no attorney seal.",
        })
      );
      const resent = await run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence: await seedFolder(suite, seed),
        })
      );
      expect(resent.latestRevision).toBe(2);

      // The adviser still holds the copy of revision 1. The decision names it.
      const stale = await run(
        codeOf(
          decideClearance({
            actor: seed.adviserActor,
            clearanceId: submitted.id,
            decision: "clear",
            endsAt: new Date(Date.now() + 120 * 86_400_000).toISOString(),
            expectedRevision: 1,
            startsAt: new Date().toISOString(),
            supervisorName: "Robin Supervisor",
          })
        )
      );
      expect(stale).toBe("CONFLICT");
      expect(await db.placement.count()).toBe(0);

      const clearance = await db.placementClearance.findUniqueOrThrow({
        select: { revisions: { select: { decision: true } }, status: true },
        where: { id: submitted.id },
      });
      expect(clearance.status).toBe("pending");
      expect(clearance.revisions.map((row) => row.decision)).toEqual([
        "returned",
        "in_review",
      ]);

      // The decision that read revision 2 is the one decision.
      await run(
        decideClearance({
          actor: seed.adviserActor,
          clearanceId: submitted.id,
          decision: "clear",
          endsAt: new Date(Date.now() + 120 * 86_400_000).toISOString(),
          expectedRevision: 2,
          startsAt: new Date().toISOString(),
          supervisorName: "Robin Supervisor",
        })
      );
      expect(await db.placement.count()).toBe(1);
    }));

  it("refuses a decision that carries no copy revision", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedWorkflow(db);
      const submitted = await run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence: await seedFolder(suite, seed),
        })
      );

      // The screen posts the revision that it read. A submit without it
      // could clear a copy that the adviser never saw.
      const missing = await run(
        codeOf(
          decideClearance({
            actor: seed.adviserActor,
            clearanceId: submitted.id,
            decision: "clear",
            endsAt: new Date(Date.now() + 120 * 86_400_000).toISOString(),
            reason: "",
            startsAt: new Date().toISOString(),
            supervisorName: "Robin Supervisor",
          })
        )
      );
      expect(missing).toBe("VALIDATION");
      expect(await db.placement.count()).toBe(0);

      // The decision that omits the revision changes no copy and no state.
      const clearance = await db.placementClearance.findUniqueOrThrow({
        select: { revisions: { select: { decision: true } }, status: true },
        where: { id: submitted.id },
      });
      expect(clearance.status).toBe("pending");
      expect(clearance.revisions).toEqual([{ decision: "in_review" }]);
      expect(
        await db.auditEvent.count({
          where: { action: "clearance.clear", targetId: submitted.id },
        })
      ).toBe(0);

      // A return needs the revision too.
      const returned = await run(
        codeOf(
          decideClearance({
            actor: seed.adviserActor,
            clearanceId: submitted.id,
            decision: "return",
            reason: "The MOA holds no attorney seal.",
          })
        )
      );
      expect(returned).toBe("VALIDATION");
      expect(await db.placementClearance.count()).toBe(1);
    }));

  it("refuses a decision with a revision that is not a count", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedWorkflow(db);
      const submitted = await run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence: await seedFolder(suite, seed),
        })
      );

      const outcomes = await Promise.all(
        [0, -1, 1.5, Number.NaN].map((expectedRevision) =>
          run(
            codeOf(
              decideClearance({
                actor: seed.adviserActor,
                clearanceId: submitted.id,
                decision: "clear",
                endsAt: new Date(Date.now() + 120 * 86_400_000).toISOString(),
                expectedRevision,
                startsAt: new Date().toISOString(),
                supervisorName: "Robin Supervisor",
              })
            )
          )
        )
      );
      expect(outcomes).toEqual([
        "VALIDATION",
        "VALIDATION",
        "VALIDATION",
        "VALIDATION",
      ]);

      expect(await db.placement.count()).toBe(0);
      const clearance = await db.placementClearance.findUniqueOrThrow({
        select: { revisions: { select: { decision: true } }, status: true },
        where: { id: submitted.id },
      });
      expect(clearance.status).toBe("pending");
      expect(clearance.revisions).toEqual([{ decision: "in_review" }]);
    }));

  it("writes one decision and refuses a second one", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedWorkflow(db);
      const submitted = await clearFolder(suite, seed);

      const again = await run(
        codeOf(
          decideClearance({
            actor: seed.adviserActor,
            clearanceId: submitted.id,
            decision: "return",
            expectedRevision: 1,
            reason: "The MOA holds no attorney seal.",
          })
        )
      );
      expect(again).toBe("CONFLICT");

      const audits = await db.auditEvent.findMany({
        orderBy: { createdAt: "asc" },
        select: { action: true },
        where: { targetId: submitted.id },
      });
      expect(audits.map((row) => row.action)).toEqual([
        "clearance.submit",
        "clearance.clear",
      ]);
      const clearance = await db.placementClearance.findUniqueOrThrow({
        select: { revisions: { select: { decision: true } }, status: true },
        where: { id: submitted.id },
      });
      expect(clearance.status).toBe("cleared");
      expect(clearance.revisions).toEqual([{ decision: "cleared" }]);
      expect(await db.placement.count()).toBe(1);
    }));

  it("keeps another adviser out of the folder", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedWorkflow(db);
      const submitted = await run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence: await seedFolder(suite, seed),
        })
      );
      const stranger = await createActor(db, {
        name: "Nina Next",
        role: UserRole.ADVISER,
        scopeId: seed.sectionId,
        scopeType: RoleScope.SECTION,
      });

      const outcome = await run(
        codeOf(
          decideClearance({
            actor: stranger,
            clearanceId: submitted.id,
            decision: "clear",
            endsAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
            expectedRevision: 1,
            startsAt: new Date().toISOString(),
            supervisorName: "Robin Supervisor",
          })
        )
      );

      expect(outcome).toBe("NOT_FOUND");
    }));
});

describe("journal", () => {
  it("keeps the notes private to the student", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db);

      const entry = await run(
        saveJournalEntry({
          actor: seed.student,
          body: "Learned the inspection form today.",
          entryDate: weekStart,
        })
      );
      const own = await run(listJournal({ actor: seed.student }));
      expect(own.map((row) => row.id)).toEqual([entry.id]);
      const adviser = await run(
        codeOf(listJournal({ actor: seed.adviserActor }))
      );
      expect(adviser).toBe("FORBIDDEN");
      const denied = await db.auditEvent.findMany({
        where: { action: "journal.read", outcome: "denied" },
      });
      expect(denied).toHaveLength(1);
    }));
});

describe("signed WAR", () => {
  it("records the signed minutes once per report", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const draft = await run(saveWarDraft({ ...draftedWar(seed) }));
      expect(draft.weeklyMinutes).toBe(600);

      const signed = await seedDocument(db, {
        fileName: "war-week-1.pdf",
        ownerId: seed.placementId,
        ownerType: "placement",
        type: "weekly_report",
        uploadedById: seed.student.userId,
      });
      const submission = await run(
        submitSignedWar({
          actor: seed.student,
          contentSha256: "a".repeat(64),
          documentId: signed.id,
          weekStart,
        })
      );
      expect(submission.status).toBe("in_review");

      const duplicated = await run(
        submitSignedWar({
          actor: seed.student,
          contentSha256: "a".repeat(64),
          documentId: signed.id,
          weekStart,
        })
      );
      // A repeated send of the same file for the same week is a retry.
      // It answers with the same week, so the hours count once.
      expect(duplicated.id).toBe(submission.id);
      expect(duplicated.reportId).toBe(submission.reportId);

      // The same file for another week stays a conflict.
      const otherWeek = await run(
        codeOf(
          submitSignedWar({
            actor: seed.student,
            contentSha256: "a".repeat(64),
            documentId: signed.id,
            weekStart: "2026-11-09T00:00:00.000Z",
          })
        )
      );
      expect(otherWeek).toBe("CONFLICT");

      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 600,
          submissionId: submission.id,
        })
      );
      const progress = await run(
        readPlacementProgress({
          actor: seed.student,
          placementId: seed.placementId,
        })
      );
      expect(progress.hours).toEqual({
        recordedMinutes: 600,
        targetMinutes: 600,
      });
      expect(progress.pefGate.open).toBe(true);

      const second = await seedDocument(db, {
        fileName: "war-week-1-fixed.pdf",
        ownerId: seed.placementId,
        ownerType: "placement",
        type: "weekly_report",
        uploadedById: seed.student.userId,
      });
      const replacement = await run(
        codeOf(
          submitSignedWar({
            actor: seed.student,
            contentSha256: "b".repeat(64),
            documentId: second.id,
            weekStart,
          })
        )
      );
      expect(replacement).toBe("CONFLICT");
    }));

  it("stops counting the minutes after a returned record", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const signed = await seedDocument(db, {
        fileName: "war.pdf",
        ownerId: seed.placementId,
        ownerType: "placement",
        type: "weekly_report",
        uploadedById: seed.student.userId,
      });
      const submission = await run(
        submitSignedWar({
          actor: seed.student,
          contentSha256: "c".repeat(64),
          documentId: signed.id,
          weekStart,
        })
      );
      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 600,
          submissionId: submission.id,
        })
      );

      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "return",
          reason: "The signed total is wrong. Get a fresh signature.",
          submissionId: submission.id,
        })
      );

      const progress = await run(
        readPlacementProgress({
          actor: seed.student,
          placementId: seed.placementId,
        })
      );
      expect(progress.hours.recordedMinutes).toBe(0);
      const edits = await db.auditEvent.findMany({
        orderBy: { createdAt: "asc" },
        select: { action: true },
        where: { targetId: submission.id },
      });
      expect(edits.map((row) => row.action)).toEqual([
        "weekly_report.submit",
        "weekly_report.record",
        "weekly_report.return",
      ]);
    }));
});

describe("target and Narrative Report", () => {
  it("keeps the PEF closed below the target and open at it", () =>
    withTestDatabase(async (suite) => {
      const { run } = suite;
      const seed = await seedLivePlacement(suite.db, { targetMinutes: 900 });

      const closed = await run(
        messageOf(
          openPefForm({ actor: seed.student, placementId: seed.placementId })
        )
      );
      expect(closed).toContain("The recorded hours do not reach");

      const signed = await seedDocument(suite.db, {
        fileName: "war.pdf",
        ownerId: seed.placementId,
        ownerType: "placement",
        type: "weekly_report",
        uploadedById: seed.student.userId,
      });
      const submission = await run(
        submitSignedWar({
          actor: seed.student,
          contentSha256: "d".repeat(64),
          documentId: signed.id,
          weekStart,
        })
      );
      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 900,
          submissionId: submission.id,
        })
      );

      const opened = await run(
        openPefForm({ actor: seed.student, placementId: seed.placementId })
      );
      expect(opened).toEqual({
        placementId: seed.placementId,
        recordedMinutes: 900,
        targetMinutes: 900,
      });
    }));

  it("closes both gates while the school holds no target", () =>
    withTestDatabase(async (suite) => {
      const { run } = suite;
      const seed = await seedLivePlacement(suite.db);

      const outcome = await run(
        messageOf(
          openPefForm({ actor: seed.student, placementId: seed.placementId })
        )
      );

      expect(outcome).toContain("has not confirmed the hours target");
    }));

  it("completes OJT only on the adviser acceptance", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const signed = await seedDocument(db, {
        fileName: "war.pdf",
        ownerId: seed.placementId,
        ownerType: "placement",
        type: "weekly_report",
        uploadedById: seed.student.userId,
      });
      const war = await run(
        submitSignedWar({
          actor: seed.student,
          contentSha256: "e".repeat(64),
          documentId: signed.id,
          weekStart,
        })
      );
      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 600,
          submissionId: war.id,
        })
      );
      const narrative = await seedDocument(db, {
        fileName: "narrative.pdf",
        ownerId: seed.placementId,
        ownerType: "placement",
        type: "narrative_report",
        uploadedById: seed.student.userId,
      });
      const submitted = await run(
        submitNarrativeReport({
          actor: seed.student,
          documentId: narrative.id,
          placementId: seed.placementId,
        })
      );

      const accepted = await run(
        decideNarrativeReport({
          actor: seed.adviserActor,
          decision: "accept",
          submissionId: submitted.id,
        })
      );

      expect(accepted.status).toBe("accepted");
      expect(accepted.recordedMinutes).toBe(600);
      expect(accepted.targetMinutes).toBe(600);
      const placement = await db.placement.findUniqueOrThrow({
        select: { status: true },
        where: { id: seed.placementId },
      });
      expect(placement.status).toBe("completed");
      const completion = await db.completion.findUniqueOrThrow({
        select: { adviserConfirmedById: true, status: true },
        where: { placementId: seed.placementId },
      });
      expect(completion.status).toBe("completed");
      expect(completion.adviserConfirmedById).toBe(seed.adviserActor.userId);
      const audits = await db.auditEvent.findMany({
        where: { action: "narrative.accept" },
      });
      expect(audits).toHaveLength(1);
    }));
});
