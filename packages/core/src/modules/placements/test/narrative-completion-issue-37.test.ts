import type { Database } from "@catalyst-v2/db";
import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import {
  decideNarrativeReport as decideNarrativeReportEffect,
  decideWar as decideWarEffect,
  openPefForm as openPefFormEffect,
  readAdviserPlacement as readAdviserPlacementEffect,
  readStudentPlacement as readStudentPlacementEffect,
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
} from "@core/test/harness/workflow.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const decideNarrativeReport = decideNarrativeReportEffect;

const decideWar = decideWarEffect;

const openPefForm = openPefFormEffect;

const readAdviserPlacement = readAdviserPlacementEffect;

const readStudentPlacement = readStudentPlacementEffect;

const submitNarrativeReport = submitNarrativeReportEffect;

const submitSignedWar = submitSignedWarEffect;

const target = 600;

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

const weekMonday = (base: Date, index: number) => {
  const day = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate())
  );

  const weekday = (day.getUTCDay() + 6) % 7;
  const monday = new Date(day.getTime() - weekday * 86_400_000);

  return new Date(monday.getTime() + index * 7 * 86_400_000).toISOString();
};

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
) => {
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

const pendingNarrative = async (
  db: Database,
  input: { placementId: string; uploadedById: string }
) => {
  const file = await seedDocument(db, {
    fileName: "narrative.pdf",
    ownerId: input.placementId,
    ownerType: "placement",
    type: "narrative_report",
    uploadedById: input.uploadedById,
  });

  return await db.narrativeSubmission.create({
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
  it("names why the acceptance is closed below the target", async () => {
    await withTestDatabase(async (suite) => {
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

      expect(detail.placement.hours).toStrictEqual({
        recordedMinutes: 0,
        targetMinutes: target,
      });
      expect(detail.narrativeGate).toStrictEqual({
        open: false,
        reason: "The recorded hours do not reach the program target yet.",
      });
    });
  });

  it("names the unconfirmed target when the program holds none", async () => {
    await withTestDatabase(async (suite) => {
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

      expect(detail.narrativeGate).toStrictEqual({
        open: false,
        reason:
          "The school has not confirmed the hours target for this program.",
      });
    });
  });

  it("opens the gate at the confirmed target", async () => {
    await withTestDatabase(async (suite) => {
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

      expect(detail.narrativeGate).toStrictEqual({ open: true, reason: null });
    });
  });
});

describe("the finish of OJT", () => {
  it("keeps the target of the acceptance after a target change", async () => {
    await withTestDatabase(async (suite) => {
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

      const raised = target * 2;
      await db.program.update({
        data: { ojtTargetMinutes: raised },
        where: { id: seed.programId },
      });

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

      expect(blockedDetail.narrativeGate).toStrictEqual({
        open: false,
        reason: "The recorded hours do not reach the program target yet.",
      });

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

      expect(accepted).toMatchObject({
        status: "accepted",
        targetMinutes: raised,
      });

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

      const student = await run(readStudentPlacement({ actor: seed.student }));

      expect({
        accepted: detail.narratives[0],
        count: detail.narratives.length,
        student: {
          ojtComplete: student.ojtComplete,
          status: student.status,
        },
        targetMinutes: detail.placement.hours.targetMinutes,
      }).toMatchObject({
        accepted: {
          recordedMinutes: raised,
          status: "accepted",
          targetMinutes: raised,
        },
        count: 1,
        student: { ojtComplete: true, status: "completed" },
        targetMinutes: lowerTarget,
      });
    });
  });

  it("refuses the acceptance of a second adviser", async () => {
    await withTestDatabase(async (suite) => {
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

      const student = await run(readStudentPlacement({ actor: seed.student }));
      expect(student.narrativeStatus).toBe("in_review");
      expect(student.ojtComplete).toBeFalsy();
      expect(student.status).toBe("active");
    });
  });

  it("keeps the PEF closed below the confirmed target", async () => {
    await withTestDatabase(async (suite) => {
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
    });
  });
});
