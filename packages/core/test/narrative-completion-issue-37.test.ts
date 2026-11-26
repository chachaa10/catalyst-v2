/**
 * Issue 37: finish OJT with the PEF and the Narrative Report.
 *
 * The adviser screen shows the decision gate, so it never offers an acceptance
 * that the domain refuses. The accepted report keeps the target it was decided
 * under, so a later target change keeps the signed evidence. Only the adviser
 * of record accepts, and the acceptance is the only path to completion.
 */
import type { Database } from "@catalyst-v2/db";
import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  decideNarrativeReport,
  decideWar,
  openPefForm,
  readAdviserPlacement,
  readStudentPlacement,
  submitNarrativeReport,
  submitSignedWar,
} from "../src/modules/placements/placements.public";
import type { Actor } from "../src/shared/actor";
import { withTestDatabase } from "./harness/database";
import type { TestSuite } from "./harness/database";
import { createActor } from "./harness/recruitment-fixtures";
import { seedDocument, seedLivePlacement } from "./harness/workflow-fixtures";

const target = 600;

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

/** The Monday of the week that holds the date, `index` weeks ahead. */
const weekMonday = (base: Date, index: number): string => {
  const day = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate())
  );
  const weekday = (day.getUTCDay() + 6) % 7;
  const monday = new Date(day.getTime() - weekday * 86_400_000);
  return new Date(monday.getTime() + index * 7 * 86_400_000).toISOString();
};

/** One signed week that the adviser records, so the recorded total grows. */
const recordWeek = async (
  suite: TestSuite,
  input: {
    adviser: Actor;
    hashSeed: string;
    minutes: number;
    placementId: string;
    student: Actor;
    weekStart: string;
  }
): Promise<void> => {
  const file = await seedDocument(suite.db, {
    fileName: `war-${input.hashSeed}.pdf`,
    ownerId: input.placementId,
    ownerType: "placement",
    type: "weekly_report",
    uploadedById: input.student.userId,
  });
  const submitted = await suite.run(
    submitSignedWar({
      actor: input.student,
      contentSha256: input.hashSeed.repeat(64).slice(0, 64),
      documentId: file.id,
      weekStart: input.weekStart,
    })
  );
  await suite.run(
    decideWar({
      actor: input.adviser,
      decision: "record",
      recordedMinutes: input.minutes,
      submissionId: submitted.id,
    })
  );
};

/** A finished report that waits for the adviser, without the send gate. */
const pendingNarrative = async (
  db: Database,
  input: { placementId: string; uploadedById: string }
): Promise<{ id: string }> => {
  const file = await seedDocument(db, {
    fileName: "narrative.pdf",
    ownerId: input.placementId,
    ownerType: "placement",
    type: "narrative_report",
    uploadedById: input.uploadedById,
  });
  return db.narrativeSubmission.create({
    data: {
      documentId: file.id,
      placementId: input.placementId,
      revision: 1,
      status: "in_review",
      submittedById: input.uploadedById,
    },
    select: { id: true },
  });
};

describe("the Narrative Report decision gate", () => {
  it("names why the acceptance is closed below the target", () =>
    withTestDatabase(async (suite) => {
      const seed = await seedLivePlacement(suite.db, {
        targetMinutes: target,
      });
      await pendingNarrative(suite.db, {
        placementId: seed.placementId,
        uploadedById: seed.student.userId,
      });

      const detail = await suite.run(
        readAdviserPlacement({
          actor: seed.adviserActor,
          placementId: seed.placementId,
        })
      );

      expect(detail.placement.hours).toEqual({
        recordedMinutes: 0,
        targetMinutes: target,
      });
      expect(detail.narrativeGate).toEqual({
        open: false,
        reason: "The recorded hours do not reach the program target yet.",
      });
    }));

  it("names the unconfirmed target when the program holds none", () =>
    withTestDatabase(async (suite) => {
      const seed = await seedLivePlacement(suite.db);
      await pendingNarrative(suite.db, {
        placementId: seed.placementId,
        uploadedById: seed.student.userId,
      });

      const detail = await suite.run(
        readAdviserPlacement({
          actor: seed.adviserActor,
          placementId: seed.placementId,
        })
      );

      expect(detail.narrativeGate).toEqual({
        open: false,
        reason:
          "The school has not confirmed the hours target for this program.",
      });
    }));

  it("opens the gate at the confirmed target", () =>
    withTestDatabase(async (suite) => {
      const seed = await seedLivePlacement(suite.db, {
        targetMinutes: target,
      });
      await recordWeek(suite, {
        adviser: seed.adviserActor,
        hashSeed: "a",
        minutes: target,
        placementId: seed.placementId,
        student: seed.student,
        weekStart: weekMonday(new Date(Date.now() - 20 * 86_400_000), 0),
      });
      await pendingNarrative(suite.db, {
        placementId: seed.placementId,
        uploadedById: seed.student.userId,
      });

      const detail = await suite.run(
        readAdviserPlacement({
          actor: seed.adviserActor,
          placementId: seed.placementId,
        })
      );

      expect(detail.narrativeGate).toEqual({ open: true, reason: null });
    }));
});

describe("the finish of OJT", () => {
  it("keeps the target of the acceptance after a target change", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: target });
      await recordWeek(suite, {
        adviser: seed.adviserActor,
        hashSeed: "b",
        minutes: target,
        placementId: seed.placementId,
        student: seed.student,
        weekStart: weekMonday(new Date(Date.now() - 20 * 86_400_000), 0),
      });
      const file = await seedDocument(db, {
        fileName: "narrative.pdf",
        ownerId: seed.placementId,
        ownerType: "placement",
        type: "narrative_report",
        uploadedById: seed.student.userId,
      });
      const report = await run(
        submitNarrativeReport({
          actor: seed.student,
          documentId: file.id,
          placementId: seed.placementId,
        })
      );

      // The school raises the target before the adviser decides.
      const raised = target * 2;
      await db.program.update({
        data: { ojtTargetMinutes: raised },
        where: { id: seed.programId },
      });

      // The recorded hours no longer reach the target, so the acceptance waits.
      const blocked = await run(
        codeOf(
          decideNarrativeReport({
            actor: seed.adviserActor,
            decision: "accept",
            submissionId: report.id,
          })
        )
      );
      expect(blocked).toBe("CONFLICT");
      const blockedDetail = await run(
        readAdviserPlacement({
          actor: seed.adviserActor,
          placementId: seed.placementId,
        })
      );
      expect(blockedDetail.narrativeGate).toEqual({
        open: false,
        reason: "The recorded hours do not reach the program target yet.",
      });

      // The extra week reaches the raised target, and the report is accepted.
      await recordWeek(suite, {
        adviser: seed.adviserActor,
        hashSeed: "c",
        minutes: target,
        placementId: seed.placementId,
        student: seed.student,
        weekStart: weekMonday(new Date(Date.now() - 13 * 86_400_000), 0),
      });
      const accepted = await run(
        decideNarrativeReport({
          actor: seed.adviserActor,
          decision: "accept",
          submissionId: report.id,
        })
      );
      expect(accepted.status).toBe("accepted");
      expect(accepted.targetMinutes).toBe(raised);

      // A later target change keeps the evidence of the accepted report.
      const lowerTarget = target;
      await db.program.update({
        data: { ojtTargetMinutes: lowerTarget },
        where: { id: seed.programId },
      });
      const detail = await run(
        readAdviserPlacement({
          actor: seed.adviserActor,
          placementId: seed.placementId,
        })
      );
      expect(detail.narratives).toHaveLength(1);
      expect(detail.narratives[0]).toMatchObject({
        recordedMinutes: raised,
        status: "accepted",
        targetMinutes: raised,
      });
      expect(detail.placement.hours.targetMinutes).toBe(lowerTarget);

      const student = await run(readStudentPlacement({ actor: seed.student }));
      expect(student.ojtComplete).toBe(true);
      expect(student.status).toBe("completed");
    }));

  it("refuses the acceptance of a second adviser", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: target });
      await recordWeek(suite, {
        adviser: seed.adviserActor,
        hashSeed: "d",
        minutes: target,
        placementId: seed.placementId,
        student: seed.student,
        weekStart: weekMonday(new Date(Date.now() - 20 * 86_400_000), 0),
      });
      const file = await seedDocument(db, {
        fileName: "narrative.pdf",
        ownerId: seed.placementId,
        ownerType: "placement",
        type: "narrative_report",
        uploadedById: seed.student.userId,
      });
      const report = await run(
        submitNarrativeReport({
          actor: seed.student,
          documentId: file.id,
          placementId: seed.placementId,
        })
      );
      const otherAdviser = await createActor(db, {
        name: "Other Adviser",
        role: UserRole.ADVISER,
        scopeId: seed.sectionId,
        scopeType: RoleScope.SECTION,
      });

      const refused = await run(
        codeOf(
          decideNarrativeReport({
            actor: otherAdviser,
            decision: "accept",
            submissionId: report.id,
          })
        )
      );
      expect(refused).toBe("NOT_FOUND");

      // The report waits for the adviser of record, and OJT stays open.
      const student = await run(readStudentPlacement({ actor: seed.student }));
      expect(student.narrativeStatus).toBe("in_review");
      expect(student.ojtComplete).toBe(false);
      expect(student.status).toBe("active");
    }));

  it("keeps the PEF closed below the confirmed target", () =>
    withTestDatabase(async (suite) => {
      const seed = await seedLivePlacement(suite.db, { targetMinutes: target });
      const closed = await suite.run(
        codeOf(
          openPefForm({
            actor: seed.student,
            placementId: seed.placementId,
          })
        )
      );
      expect(closed).toBe("CONFLICT");
    }));
});
