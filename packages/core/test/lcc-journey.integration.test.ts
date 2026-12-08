import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import {
  listApplications,
  respondToOffer,
  sendOffer,
  applyToPosting,
  reviewApplication,
} from "@core/modules/applications/applications.public";
import {
  decideClearance,
  decideNarrativeReport,
  decideWar,
  listAdviserPlacements,
  listWarWeeks,
  reassignPlacementAdviser,
  openPefForm,
  readPlacementProgress,
  readStudentPlacement,
  requestClearance,
  saveWarDraft,
  submitNarrativeReport,
  submitSignedWar,
} from "@core/modules/placements/placements.public";
import { exportOjtAggregate } from "@core/modules/reporting/reporting.public";
import type { OjtAggregateFilter } from "@core/modules/reporting/reporting.public";
import { withTestDatabase } from "@core/test/harness/database";
import type { TestSuite } from "@core/test/harness/database";
import { createActor } from "@core/test/harness/recruitment.fixture";
import {
  seedApplicant,
  seedDocument,
  seedLivePlacement,
} from "@core/test/harness/workflow.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const target = 600;

const weekMonday = (base: Date, index: number) => {
  const day = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate())
  );

  const weekday = (day.getUTCDay() + 6) % 7;
  const monday = new Date(day.getTime() - weekday * 86_400_000);

  return new Date(monday.getTime() + index * 7 * 86_400_000).toISOString();
};

const runDay = () => new Date();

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

const warDays = (accomplishments: string, workDate: string) => [
  {
    accomplishments,
    netMinutes: 480,
    ranges: [{ endMinute: 720, startMinute: 480 }],
    workDate,
  },
];

const signedWar = async (
  suite: TestSuite,
  input: {
    fileName: string;
    hash: string;
    placementId: string;
    uploadedById: string;
  }
) =>
  await seedDocument(suite.db, {
    fileName: input.fileName,
    ownerId: input.placementId,
    ownerType: "placement",
    type: "weekly_report",
    uploadedById: input.uploadedById,
  }).then((document) => ({ documentId: document.id, hash: input.hash }));

describe("the portal route end to end", () => {
  it("walks the student from the application to the completed OJT", async () => {
    await withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const applicant = await seedApplicant(db, { targetMinutes: target });

      const employer = await createActor(db, {
        name: "Eve Employer",
        role: UserRole.EMPLOYER,
        scopeId: applicant.companyId,
        scopeType: RoleScope.COMPANY,
      });

      await db.companyMembership.create({
        data: {
          companyId: applicant.companyId,
          status: "active",
          userId: employer.userId,
        },
      });

      const acceptance = await seedDocument(db, {
        fileName: "company-acceptance.pdf",
        ownerId: applicant.profileId,
        ownerType: "student_profile",
        type: "company_acceptance",
        uploadedById: applicant.student.userId,
      });

      const moa = await seedDocument(db, {
        fileName: "moa.pdf",
        ownerId: applicant.profileId,
        ownerType: "student_profile",
        type: "moa",
        uploadedById: applicant.student.userId,
      });

      const scr = await seedDocument(db, {
        fileName: "scr.pdf",
        ownerId: applicant.profileId,
        ownerType: "student_profile",
        type: "statement_of_co_responsibility",
        uploadedById: applicant.student.userId,
      });

      const application = await run(
        applyToPosting({
          actor: applicant.student,
          consent: true,
          endorsementDocumentId: applicant.endorsementDocumentId,
          postingId: applicant.postingId,
          resumeDocumentId: applicant.resumeDocumentId,
        })
      );

      const queue = await run(
        listApplications({ actor: employer, search: "" })
      );

      expect({
        postingId: application.postingId,
        queue: queue.map((row) => row.applicationId),
        status: application.status,
      }).toStrictEqual({
        postingId: applicant.postingId,
        queue: [application.applicationId],
        status: "submitted",
      });
      await run(
        reviewApplication({
          actor: employer,
          applicationId: application.applicationId,
          status: "shortlisted",
        })
      );

      const sent = await run(
        sendOffer({
          actor: employer,
          applicationId: application.applicationId,
          responseDeadline: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        })
      );

      const answered = await run(
        respondToOffer({
          actor: applicant.student,
          offerId: sent.offer.id,
          response: "accept",
        })
      );

      const posting = await db.posting.findUniqueOrThrow({
        select: { filledSlots: true },
        where: { id: applicant.postingId },
      });

      expect({
        answeredStatus: answered.application.status,
        filledSlots: posting.filledSlots,
        sentApplicationStatus: sent.application.status,
        sentOfferStatus: sent.offer.status,
      }).toStrictEqual({
        answeredStatus: "accepted",
        filledSlots: 1,
        sentApplicationStatus: "offered",
        sentOfferStatus: "open",
      });

      const folder = await run(
        requestClearance({
          actor: applicant.student,
          applicationId: application.applicationId,
          evidence: [
            { documentId: acceptance.id, kind: "company_acceptance" },
            { documentId: moa.id, kind: "memorandum_of_agreement" },
            {
              documentId: scr.id,
              kind: "statement_of_co_responsibility",
            },
          ],
        })
      );

      const cleared = await run(
        decideClearance({
          actor: applicant.adviserActor,
          clearanceId: folder.id,
          decision: "clear",
          endsAt: new Date(Date.now() + 120 * 86_400_000).toISOString(),
          expectedRevision: folder.latestRevision ?? 1,
          startsAt: new Date().toISOString(),
          supervisorName: "Robin Supervisor",
        })
      );

      const placementId = cleared.placementId ?? "";

      const placement = await run(
        readStudentPlacement({ actor: applicant.student })
      );

      expect({
        clearedPlacementId: cleared.placementId,
        clearedStatus: cleared.status,
        folderDecision: folder.latestDecision,
        placementId: placement.id,
        placementRoute: placement.route,
        placementStatus: placement.status,
      }).toStrictEqual({
        clearedPlacementId: placementId,
        clearedStatus: "cleared",
        folderDecision: "in_review",
        placementId,
        placementRoute: "outside",
        placementStatus: "active",
      });

      const weekOne = weekMonday(runDay(), 1);
      const weekTwo = weekMonday(runDay(), 2);

      const draft = await run(
        saveWarDraft({
          actor: applicant.student,
          days: warDays("Cleaned 1 computer", weekOne),
          supervisorName: "Robin Supervisor",
          weekStart: weekOne,
        })
      );

      const beforeSubmit = await run(
        readPlacementProgress({
          actor: applicant.student,
          placementId,
        })
      );

      const firstWeek = await signedWar(suite, {
        fileName: "war-week-1.pdf",
        hash: "1".repeat(64),
        placementId,
        uploadedById: applicant.student.userId,
      });

      const submitted = await run(
        submitSignedWar({
          actor: applicant.student,
          contentSha256: firstWeek.hash,
          documentId: firstWeek.documentId,
          weekStart: weekOne,
        })
      );

      const duplicate = await run(
        submitSignedWar({
          actor: applicant.student,
          contentSha256: firstWeek.hash,
          documentId: firstWeek.documentId,
          weekStart: weekOne,
        })
      );

      await run(
        decideWar({
          actor: applicant.adviserActor,
          decision: "record",
          recordedMinutes: 480,
          submissionId: submitted.id,
        })
      );

      const afterRecord = await run(
        readPlacementProgress({
          actor: applicant.student,
          placementId,
        })
      );

      const closed = await run(
        messageOf(openPefForm({ actor: applicant.student, placementId }))
      );

      expect({
        afterRecordHours: afterRecord.hours,
        beforeSubmitHours: beforeSubmit.hours.recordedMinutes,
        closedMessage: closed.includes("do not reach the program target"),
        beforeSubmitWeeklyMinutes: beforeSubmit.weeklyMinutes,
        draftWeeklyMinutes: draft.weeklyMinutes,
        duplicateId: duplicate.id,
        submittedId: submitted.id,
        submittedStatus: submitted.status,
      }).toStrictEqual({
        afterRecordHours: { recordedMinutes: 480, targetMinutes: target },
        beforeSubmitHours: 0,
        closedMessage: true,
        beforeSubmitWeeklyMinutes: 480,
        draftWeeklyMinutes: 480,
        duplicateId: submitted.id,
        submittedId: submitted.id,
        submittedStatus: "in_review",
      });

      await run(
        saveWarDraft({
          actor: applicant.student,
          days: [
            {
              accomplishments: "Filed 12 inspection forms",
              netMinutes: 120,
              ranges: [],
              workDate: weekTwo,
            },
          ],
          weekStart: weekTwo,
        })
      );

      const secondWeek = await signedWar(suite, {
        fileName: "war-week-2.pdf",
        hash: "2".repeat(64),
        placementId,
        uploadedById: applicant.student.userId,
      });

      const second = await run(
        submitSignedWar({
          actor: applicant.student,
          contentSha256: secondWeek.hash,
          documentId: secondWeek.documentId,
          weekStart: weekTwo,
        })
      );

      await run(
        decideWar({
          actor: applicant.adviserActor,
          decision: "record",
          recordedMinutes: 120,
          submissionId: second.id,
        })
      );

      const opened = await run(
        openPefForm({ actor: applicant.student, placementId })
      );

      const narrative = await seedDocument(db, {
        fileName: "narrative.pdf",
        ownerId: placementId,
        ownerType: "placement",
        type: "narrative_report",
        uploadedById: applicant.student.userId,
      });

      const report = await run(
        submitNarrativeReport({
          actor: applicant.student,
          documentId: narrative.id,
          placementId,
        })
      );

      const accepted = await run(
        decideNarrativeReport({
          actor: applicant.adviserActor,
          decision: "accept",
          submissionId: report.id,
        })
      );

      const finished = await run(
        readStudentPlacement({ actor: applicant.student })
      );

      expect({
        acceptedMinutes: accepted.recordedMinutes,
        acceptedStatus: accepted.status,
        finishedHours: finished.hours.recordedMinutes,
        finishedNarrative: finished.narrativeStatus,
        finishedOjtComplete: finished.ojtComplete,
        finishedStatus: finished.status,
        opened,
        reportStatus: report.status,
      }).toStrictEqual({
        acceptedMinutes: target,
        acceptedStatus: "accepted",
        finishedHours: target,
        finishedNarrative: "accepted",
        finishedOjtComplete: true,
        finishedStatus: "completed",
        opened: { placementId, recordedMinutes: target, targetMinutes: target },
        reportStatus: "in_review",
      });
    });
  });
});

describe("the correction journey", () => {
  it("returns a WAR, records the new revision, and keeps the history", async () => {
    await withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: target });
      const weekOne = weekMonday(new Date(Date.now() - 30 * 86_400_000), 0);

      const firstFile = await signedWar(suite, {
        fileName: "war-week-1.pdf",
        hash: "3".repeat(64),
        placementId: seed.placementId,
        uploadedById: seed.student.userId,
      });

      const first = await run(
        submitSignedWar({
          actor: seed.student,
          contentSha256: firstFile.hash,
          documentId: firstFile.documentId,
          weekStart: weekOne,
        })
      );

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

      const afterReturn = await run(
        readPlacementProgress({
          actor: seed.student,
          placementId: seed.placementId,
        })
      );

      expect(afterReturn.hours.recordedMinutes).toBe(0);

      const correctedFile = await signedWar(suite, {
        fileName: "war-week-1-corrected.pdf",
        hash: "4".repeat(64),
        placementId: seed.placementId,
        uploadedById: seed.student.userId,
      });

      const corrected = await run(
        submitSignedWar({
          actor: seed.student,
          contentSha256: correctedFile.hash,
          documentId: correctedFile.documentId,
          weekStart: weekOne,
        })
      );

      expect(corrected.revision).toBe(2);

      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 360,
          submissionId: corrected.id,
        })
      );

      const afterCorrection = await run(
        readPlacementProgress({
          actor: seed.student,
          placementId: seed.placementId,
        })
      );

      expect(afterCorrection.hours.recordedMinutes).toBe(360);

      const history = await db.warSubmission.findMany({
        orderBy: { revision: "asc" },
        select: {
          recordedMinutes: true,
          returnReason: true,
          revision: true,
          status: true,
        },
        where: { placementId: seed.placementId },
      });

      expect(history).toStrictEqual([
        {
          recordedMinutes: null,
          returnReason: "The signed total is wrong. Get a fresh signature.",
          revision: 1,
          status: "returned",
        },
        {
          recordedMinutes: 360,
          returnReason: null,
          revision: 2,
          status: "recorded",
        },
      ]);

      const weeks = await run(
        listWarWeeks({
          actor: seed.adviserActor,
          placementId: seed.placementId,
        })
      );

      expect({
        draftDays: weeks[0]?.draftDays,
        length: weeks.length,
        revision: weeks[0]?.revision,
      }).toStrictEqual({ draftDays: null, length: 1, revision: 2 });
    });
  });

  it("moves the reviewer of a clearance placement and keeps its hours", async () => {
    await withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: target });
      const weekOne = weekMonday(new Date(Date.now() - 30 * 86_400_000), 0);

      const nextAdviser = await createActor(db, {
        name: "Nina Next",
        role: UserRole.ADVISER,
        scopeId: seed.institutionId,
        scopeType: RoleScope.INSTITUTION,
      });

      const warFile = await signedWar(suite, {
        fileName: "war-move.pdf",
        hash: "5".repeat(64),
        placementId: seed.placementId,
        uploadedById: seed.student.userId,
      });

      const war = await run(
        submitSignedWar({
          actor: seed.student,
          contentSha256: warFile.hash,
          documentId: warFile.documentId,
          weekStart: weekOne,
        })
      );

      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 240,
          submissionId: war.id,
        })
      );

      const moved = await run(
        reassignPlacementAdviser({
          actor: seed.adminActor,
          adviserId: nextAdviser.userId,
          placementId: seed.placementId,
          reason: "The old adviser left the school.",
        })
      );

      expect({
        adviserId: moved.adviserId,
        recordedMinutes: moved.hours.recordedMinutes,
      }).toStrictEqual({ adviserId: nextAdviser.userId, recordedMinutes: 240 });

      const placement = await db.placement.findUniqueOrThrow({
        select: { adviserId: true, id: true, status: true },
        where: { id: seed.placementId },
      });

      expect(placement).toStrictEqual({
        adviserId: nextAdviser.userId,
        id: seed.placementId,
        status: "active",
      });

      const oldRows = await run(
        listAdviserPlacements({ actor: seed.adviserActor })
      );

      expect(oldRows).toHaveLength(0);

      const nextRows = await run(listAdviserPlacements({ actor: nextAdviser }));

      expect(nextRows.map((row) => row.id)).toStrictEqual([seed.placementId]);
      expect(nextRows[0]?.hours.recordedMinutes).toBe(240);
    });
  });
});

describe("the aggregate guard", () => {
  it("refuses an unknown placement state with a validation error", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: target });

      const filter: OjtAggregateFilter = {};
      Object.defineProperty(filter, "status", { value: "archived" });

      const outcome = await run(
        codeOf(
          exportOjtAggregate({
            actor: seed.adminActor,
            filter,
            now: new Date("2026-11-26T09:00:00.000Z"),
          })
        )
      );

      expect(outcome).toBe("VALIDATION");
    });
  });
});
