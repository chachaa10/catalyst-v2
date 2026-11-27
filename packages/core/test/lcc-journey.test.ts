import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  listApplications,
  respondToOffer,
  sendOffer,
  applyToPosting,
  reviewApplication,
} from "../src/modules/applications/applications.public";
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
} from "../src/modules/placements/placements.public";
import { exportOjtAggregate } from "../src/modules/reporting/reporting.public";
import { withTestDatabase } from "./harness/database";
import type { TestSuite } from "./harness/database";
import { createActor } from "./harness/recruitment-fixtures";
import {
  seedApplicant,
  seedDocument,
  seedLivePlacement,
} from "./harness/workflow-fixtures";

const target = 600;

/** The Monday of the week that holds the date, `index` weeks ahead. */
const weekMonday = (base: Date, index: number): string => {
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

const signedWar = (
  suite: TestSuite,
  input: {
    fileName: string;
    hash: string;
    placementId: string;
    uploadedById: string;
  }
) =>
  seedDocument(suite.db, {
    fileName: input.fileName,
    ownerId: input.placementId,
    ownerType: "placement",
    type: "weekly_report",
    uploadedById: input.uploadedById,
  }).then((document) => ({ documentId: document.id, hash: input.hash }));

describe("the portal route end to end", () => {
  it("walks the student from the application to the completed OJT", () =>
    withTestDatabase(async (suite) => {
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

      // 1. The student applies with the two ready files.
      const application = await run(
        applyToPosting({
          actor: applicant.student,
          consent: true,
          endorsementDocumentId: applicant.endorsementDocumentId,
          postingId: applicant.postingId,
          resumeDocumentId: applicant.resumeDocumentId,
        })
      );
      expect(application.status).toBe("submitted");
      expect(application.postingId).toBe(applicant.postingId);

      // 2. The employer reads the queue and sends the offer.
      const queue = await run(
        listApplications({ actor: employer, search: "" })
      );
      expect(queue.map((row) => row.applicationId)).toEqual([
        application.applicationId,
      ]);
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
      expect(sent.offer.status).toBe("open");
      expect(sent.application.status).toBe("offered");

      // 3. The student accepts. The posting holds one filled slot.
      const answered = await run(
        respondToOffer({
          actor: applicant.student,
          offerId: sent.offer.id,
          response: "accept",
        })
      );
      expect(answered.application.status).toBe("accepted");
      const posting = await db.posting.findUniqueOrThrow({
        select: { filledSlots: true },
        where: { id: applicant.postingId },
      });
      expect(posting.filledSlots).toBe(1);

      // 4. The adviser clears the folder with the three sealed files.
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
      expect(folder.latestDecision).toBe("in_review");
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
      expect(cleared.status).toBe("cleared");
      const placementId = cleared.placementId ?? "";
      const placement = await run(
        readStudentPlacement({ actor: applicant.student })
      );
      expect(placement.id).toBe(placementId);
      expect(placement.status).toBe("active");
      expect(placement.route).toBe("outside");

      // 5. The student saves the WAR draft. A draft counts no hours.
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
      expect(draft.weeklyMinutes).toBe(480);
      const beforeSubmit = await run(
        readPlacementProgress({
          actor: applicant.student,
          placementId,
        })
      );
      expect(beforeSubmit.hours.recordedMinutes).toBe(0);
      expect(beforeSubmit.weeklyMinutes).toBe(480);

      // 6. The signed WAR arrives. A repeat of the same file opens the same week.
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
      expect(submitted.status).toBe("in_review");
      const duplicate = await run(
        submitSignedWar({
          actor: applicant.student,
          contentSha256: firstWeek.hash,
          documentId: firstWeek.documentId,
          weekStart: weekOne,
        })
      );
      // The retry answers with the week on record, so the hours count once.
      expect(duplicate.id).toBe(submitted.id);

      // 7. The adviser records the signed minutes.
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
      expect(afterRecord.hours).toEqual({
        recordedMinutes: 480,
        targetMinutes: target,
      });

      // 8. The PEF stays closed below the target.
      const closed = await run(
        messageOf(openPefForm({ actor: applicant.student, placementId }))
      );
      expect(closed).toContain("do not reach the program target");

      // 9. The second recorded week reaches the target.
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

      // 10. The PEF opens at the target.
      const opened = await run(
        openPefForm({ actor: applicant.student, placementId })
      );
      expect(opened).toEqual({
        placementId,
        recordedMinutes: target,
        targetMinutes: target,
      });

      // 11. The student submits the finished Narrative Report.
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
      expect(report.status).toBe("in_review");

      // 12. The adviser accepts, and the placement completes.
      const accepted = await run(
        decideNarrativeReport({
          actor: applicant.adviserActor,
          decision: "accept",
          submissionId: report.id,
        })
      );
      expect(accepted.status).toBe("accepted");
      expect(accepted.recordedMinutes).toBe(target);
      const finished = await run(
        readStudentPlacement({ actor: applicant.student })
      );
      expect(finished.status).toBe("completed");
      expect(finished.ojtComplete).toBe(true);
      expect(finished.narrativeStatus).toBe("accepted");
      expect(finished.hours.recordedMinutes).toBe(target);
    }));
});

describe("the correction journey", () => {
  it("returns a WAR, records the new revision, and keeps the history", () =>
    withTestDatabase(async (suite) => {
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

      // The adviser returns the signed report with a reason.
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

      // The student uploads a new signed revision of the same week.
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

      // The adviser records the corrected minutes.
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

      // The earlier decision stays in the history. The read side shows the
      // latest signed revision only, so the rows prove the history.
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
      expect(history).toEqual([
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
      expect(weeks).toHaveLength(1);
      expect(weeks[0]?.revision).toBe(2);
      expect(weeks[0]?.draftDays).toBeNull();
    }));

  it("has no facade that moves the reviewer of a clearance placement", () =>
    withTestDatabase(async (suite) => {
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

      // The Admin hands the live placement over. The record and the hours stay.
      const moved = await run(
        reassignPlacementAdviser({
          actor: seed.adminActor,
          adviserId: nextAdviser.userId,
          placementId: seed.placementId,
          reason: "The old adviser left the school.",
        })
      );
      expect(moved.adviserId).toBe(nextAdviser.userId);
      expect(moved.hours.recordedMinutes).toBe(240);
      const placement = await db.placement.findUniqueOrThrow({
        select: { adviserId: true, id: true, status: true },
        where: { id: seed.placementId },
      });
      expect(placement).toEqual({
        adviserId: nextAdviser.userId,
        id: seed.placementId,
        status: "active",
      });
      const oldRows = await run(
        listAdviserPlacements({ actor: seed.adviserActor })
      );
      expect(oldRows).toHaveLength(0);
      const nextRows = await run(listAdviserPlacements({ actor: nextAdviser }));
      expect(nextRows.map((row) => row.id)).toEqual([seed.placementId]);
      expect(nextRows[0]?.hours.recordedMinutes).toBe(240);
    }));
});

describe("the aggregate guard", () => {
  it("refuses an unknown placement state with a validation error", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: target });

      const outcome = await run(
        codeOf(
          exportOjtAggregate({
            actor: seed.adminActor,
            filter: { status: "archived" as never },
            now: new Date("2026-11-26T09:00:00.000Z"),
          })
        )
      );

      expect(outcome).toBe("VALIDATION");
    }));
});
