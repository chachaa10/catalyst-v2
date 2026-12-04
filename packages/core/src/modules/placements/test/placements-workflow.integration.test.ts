import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import {
  decideClearance as decideClearanceEffect,
  endPlacement,
  decideNarrativeReport as decideNarrativeReportEffect,
  decideWar as decideWarEffect,
  listJournal as listJournalEffect,
  openPefForm as openPefFormEffect,
  readPlacementProgress as readPlacementProgressEffect,
  requestClearance as requestClearanceEffect,
  saveJournalEntry as saveJournalEntryEffect,
  saveWarDraft as saveWarDraftEffect,
  submitNarrativeReport as submitNarrativeReportEffect,
  submitSignedWar as submitSignedWarEffect,
} from "@core/modules/placements/placements.public";
import type { Actor } from "@core/shared/actor";
import { withTestDatabase } from "@core/test/harness/database";
import type { TestSuite } from "@core/test/harness/database";
import { createActor } from "@core/test/harness/recruitment.fixture";
import {
  seedDocument,
  seedLivePlacement,
  seedWorkflow,
} from "@core/test/harness/workflow.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const decideClearance = decideClearanceEffect;

const decideNarrativeReport = decideNarrativeReportEffect;

const decideWar = decideWarEffect;

const listJournal = listJournalEffect;

const openPefForm = openPefFormEffect;

const readPlacementProgress = readPlacementProgressEffect;

const requestClearance = requestClearanceEffect;

const saveJournalEntry = saveJournalEntryEffect;

const saveWarDraft = saveWarDraftEffect;

const submitNarrativeReport = submitNarrativeReportEffect;

const submitSignedWar = submitSignedWarEffect;

const errorCodeSchema = z.object({ code: z.string() });

const codeOf = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => {
        const parsed = errorCodeSchema.safeParse(error);

        return parsed.success ? parsed.data.code : "UNKNOWN";
      },
      onSuccess: () => "done",
    })
  );

const messageOf = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) =>
        error instanceof Error ? error.message : "UNKNOWN",
      onSuccess: () => "done",
    })
  );

const weekStart = "2026-11-02T00:00:00.000Z";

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
  it("ends a placement that came from a clearance, with the reason", async () => {
    await withTestDatabase(async (suite) => {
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

      expect(audits).toStrictEqual([
        { reason: "The company closed the site." },
      ]);
    });
  });
});

describe("clearance", () => {
  it("clears a portal folder and creates the placement", async () => {
    await withTestDatabase(async (suite) => {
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

      expect({
        applicationId: clearance.applicationId,
        revisions: clearance.revisions,
        status: clearance.status,
      }).toStrictEqual({
        applicationId: seed.applicationId,
        revisions: [{ decision: "cleared", revision: 1 }],
        status: "cleared",
      });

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

      expect({
        applicationId: placement.applicationId,
        companyName: placement.companyName,
        courseHours: placement.courseHours,
        supervisorName: placement.supervisorName,
      }).toStrictEqual({
        applicationId: null,
        companyName: placement.companyName,
        courseHours: null,
        supervisorName: "Robin Supervisor",
      });
      expect(placement.companyName.length).toBeGreaterThan(0);

      const audits = await db.auditEvent.findMany({
        orderBy: { createdAt: "asc" },
        select: { action: true },
        where: { targetId: clearance.id },
      });

      expect(audits.map((row) => row.action)).toStrictEqual([
        "clearance.submit",
        "clearance.clear",
      ]);
    });
  });

  it("clears an outside company without a company record", async () => {
    await withTestDatabase(async (suite) => {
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
    });
  });

  it("returns the same receipt for a repeat send", async () => {
    await withTestDatabase(async (suite) => {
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

      expect(first.evidence.map((row) => row.fileName)).toStrictEqual([
        "acceptance.pdf",
        "moa.pdf",
        "scr.pdf",
      ]);

      const second = await run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence,
        })
      );

      expect({
        id: second.id,
        latestRevision: second.latestRevision,
        submittedAt: second.submittedAt,
      }).toStrictEqual({
        id: first.id,
        latestRevision: first.latestRevision,
        submittedAt: first.submittedAt,
      });
      await expect(
        db.clearanceSubmission.count({
          where: { clearanceId: first.id },
        })
      ).resolves.toBe(1);
      await expect(
        db.auditEvent.count({
          where: { action: "clearance.submit", targetId: first.id },
        })
      ).resolves.toBe(1);
    });
  });

  it("returns the full folder with a reason and takes a resubmission", async () => {
    await withTestDatabase(async (suite) => {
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
      await expect(db.placement.count()).resolves.toBe(0);
    });
  });

  it("refuses an incomplete folder, a wrong file type, or a file that is not ready", async () => {
    await withTestDatabase(async (suite) => {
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

      await expect(
        run(
          codeOf(
            requestClearance({
              actor: seed.student,
              applicationId: seed.applicationId,
              evidence: folder.slice(0, 2),
            })
          )
        )
      ).resolves.toBe("VALIDATION");

      await expect(
        run(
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
      ).resolves.toBe("VALIDATION");

      await db.document.update({
        data: { scanStatus: "uploaded" },
        where: { id: first.documentId },
      });
      await expect(
        run(
          codeOf(
            requestClearance({
              actor: seed.student,
              applicationId: seed.applicationId,
              evidence: folder,
            })
          )
        )
      ).resolves.toBe("VALIDATION");
      await expect(db.placementClearance.count()).resolves.toBe(0);
    });
  });

  it("refuses a decision that read an older copy of the folder", async () => {
    await withTestDatabase(async (suite) => {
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
      await expect(db.placement.count()).resolves.toBe(0);

      const clearance = await db.placementClearance.findUniqueOrThrow({
        select: { revisions: { select: { decision: true } }, status: true },
        where: { id: submitted.id },
      });

      expect({
        revisions: clearance.revisions.map((row) => row.decision),
        status: clearance.status,
      }).toStrictEqual({
        revisions: ["returned", "in_review"],
        status: "pending",
      });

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
      await expect(db.placement.count()).resolves.toBe(1);
    });
  });

  it("refuses a decision that carries no copy revision", async () => {
    await withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedWorkflow(db);

      const submitted = await run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence: await seedFolder(suite, seed),
        })
      );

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
      await expect(db.placement.count()).resolves.toBe(0);

      const clearance = await db.placementClearance.findUniqueOrThrow({
        select: { revisions: { select: { decision: true } }, status: true },
        where: { id: submitted.id },
      });

      expect({
        revisions: clearance.revisions,
        status: clearance.status,
      }).toStrictEqual({
        revisions: [{ decision: "in_review" }],
        status: "pending",
      });
      await expect(
        db.auditEvent.count({
          where: { action: "clearance.clear", targetId: submitted.id },
        })
      ).resolves.toBe(0);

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

      const remaining = await db.placementClearance.count();
      expect({ remaining, returned }).toStrictEqual({
        remaining: 1,
        returned: "VALIDATION",
      });
    });
  });

  it("refuses a decision with a revision that is not a count", async () => {
    await withTestDatabase(async (suite) => {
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
        [0, -1, 1.5, Number.NaN].map(
          async (expectedRevision) =>
            await run(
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

      expect(outcomes).toStrictEqual([
        "VALIDATION",
        "VALIDATION",
        "VALIDATION",
        "VALIDATION",
      ]);

      await expect(db.placement.count()).resolves.toBe(0);

      const clearance = await db.placementClearance.findUniqueOrThrow({
        select: { revisions: { select: { decision: true } }, status: true },
        where: { id: submitted.id },
      });

      expect({
        revisions: clearance.revisions,
        status: clearance.status,
      }).toStrictEqual({
        revisions: [{ decision: "in_review" }],
        status: "pending",
      });
    });
  });

  it("writes one decision and refuses a second one", async () => {
    await withTestDatabase(async (suite) => {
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

      expect(audits.map((row) => row.action)).toStrictEqual([
        "clearance.submit",
        "clearance.clear",
      ]);

      const clearance = await db.placementClearance.findUniqueOrThrow({
        select: { revisions: { select: { decision: true } }, status: true },
        where: { id: submitted.id },
      });

      expect(clearance.status).toBe("cleared");
      expect(clearance.revisions).toStrictEqual([{ decision: "cleared" }]);
      await expect(db.placement.count()).resolves.toBe(1);
    });
  });

  it("keeps another adviser out of the folder", async () => {
    await withTestDatabase(async (suite) => {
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
    });
  });
});

describe("journal", () => {
  it("keeps the notes private to the student", async () => {
    await withTestDatabase(async (suite) => {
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
      expect(own.map((row) => row.id)).toStrictEqual([entry.id]);

      const adviser = await run(
        codeOf(listJournal({ actor: seed.adviserActor }))
      );

      expect(adviser).toBe("FORBIDDEN");

      const denied = await db.auditEvent.findMany({
        where: { action: "journal.read", outcome: "denied" },
      });

      expect(denied).toHaveLength(1);
    });
  });
});

describe("signed WAR", () => {
  it("records the signed minutes once per report", async () => {
    await withTestDatabase(async (suite) => {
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

      expect({
        id: duplicated.id,
        reportId: duplicated.reportId,
      }).toStrictEqual({
        id: submission.id,
        reportId: submission.reportId,
      });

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

      expect({
        hours: progress.hours,
        pefOpen: progress.pefGate.open,
      }).toStrictEqual({
        hours: { recordedMinutes: 600, targetMinutes: 600 },
        pefOpen: true,
      });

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

      expect({ otherWeek, replacement }).toStrictEqual({
        otherWeek: "CONFLICT",
        replacement: "CONFLICT",
      });
    });
  });

  it("stops counting the minutes after a returned record", async () => {
    await withTestDatabase(async (suite) => {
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

      expect(edits.map((row) => row.action)).toStrictEqual([
        "weekly_report.submit",
        "weekly_report.record",
        "weekly_report.return",
      ]);
    });
  });
});

describe("target and Narrative Report", () => {
  it("keeps the PEF closed below the target and open at it", async () => {
    await withTestDatabase(async (suite) => {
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

      expect(opened).toStrictEqual({
        placementId: seed.placementId,
        recordedMinutes: 900,
        targetMinutes: 900,
      });
    });
  });

  it("closes both gates while the school holds no target", async () => {
    await withTestDatabase(async (suite) => {
      const { run } = suite;
      const seed = await seedLivePlacement(suite.db);

      const outcome = await run(
        messageOf(
          openPefForm({ actor: seed.student, placementId: seed.placementId })
        )
      );

      expect(outcome).toContain("has not confirmed the hours target");
    });
  });

  it("completes OJT only on the adviser acceptance", async () => {
    await withTestDatabase(async (suite) => {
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

      expect({
        recordedMinutes: accepted.recordedMinutes,
        status: accepted.status,
        targetMinutes: accepted.targetMinutes,
      }).toStrictEqual({
        recordedMinutes: 600,
        status: "accepted",
        targetMinutes: 600,
      });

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
    });
  });
});
