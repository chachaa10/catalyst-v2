import { describe, expect, it } from "vitest";

import { expireOffers } from "../src/modules/applications/applications.public";
import {
  deliverNoticeOutbox,
  renderNoticeSubject,
} from "../src/modules/notifications/notifications.public";
import {
  decideClearance,
  decideNarrativeReport,
  decideWar,
  requestClearance,
  submitNarrativeReport,
  submitSignedWar,
} from "../src/modules/placements/placements.public";
import { withTestDatabase } from "./harness/database";
import type { TestSuite } from "./harness/database";
import { uniqueSlug } from "./harness/fixtures";
import {
  seedDocument,
  seedLivePlacement,
  seedWorkflow,
} from "./harness/workflow-fixtures";

const now = new Date("2026-11-20T00:00:00.000Z");

/**
 * Deliver the queued notices and return the rows of one template.
 * The delivery clock sits ahead of the queue time, so the outbox is due.
 */
const noticesFor = async (suite: TestSuite, template: string) => {
  await suite.run(deliverNoticeOutbox({ now: new Date(Date.now() + 60_000) }));
  return suite.db.notification.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      payload: true,
      relatedId: true,
      relatedType: true,
      template: true,
      userId: true,
    },
    where: { template },
  });
};

interface NoticeRow {
  payload: unknown;
  template: string;
}

const variablesOf = (row: NoticeRow | undefined): Record<string, string> => {
  const payload = row?.payload as
    | { variables?: Record<string, string> }
    | null
    | undefined;
  return payload?.variables ?? {};
};

/** The subject of one notice, built from its template and variables. */
/** The three sealed files of a complete initial folder. */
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

const subjectOf = (row: NoticeRow | undefined): string =>
  renderNoticeSubject(row?.template ?? "", variablesOf(row));

const signedWar = async (
  suite: TestSuite,
  seed: Awaited<ReturnType<typeof seedLivePlacement>>,
  weeksFromStart: number
) => {
  const weekStart = new Date(
    Date.UTC(2026, 8, 7) + weeksFromStart * 7 * 86_400_000
  );
  const document = await seedDocument(suite.db, {
    fileName: `war-${weeksFromStart + 1}.pdf`,
    ownerId: seed.placementId,
    ownerType: "placement",
    type: "weekly_report",
    uploadedById: seed.student.userId,
  });
  const submission = await suite.run(
    submitSignedWar({
      actor: seed.student,
      contentSha256: `${weeksFromStart + 1}`.padStart(64, "b"),
      documentId: document.id,
      weekStart: weekStart.toISOString(),
    })
  );
  return { submission, weekStart };
};

describe("clearance notices", () => {
  it("sends one returned notice with the reason and no reason in the subject", () =>
    withTestDatabase(async (suite) => {
      const seed = await seedWorkflow(suite.db);
      const folder = await suite.run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence: await seedFolder(suite, seed),
        })
      );

      await suite.run(
        decideClearance({
          actor: seed.adviserActor,
          clearanceId: folder.id,
          decision: "return",
          expectedRevision: 1,
          reason: "The MOA holds no attorney seal.",
        })
      );

      const rows = await noticesFor(suite, "student_clearance_returned");
      expect(rows).toHaveLength(1);
      expect(rows[0]?.userId).toBe(seed.student.userId);
      expect(rows[0]?.relatedId).toBe(folder.id);
      expect(subjectOf(rows[0])).toBe("Your initial folder needs a correction");
      expect(subjectOf(rows[0])).not.toContain("attorney seal");
      expect(variablesOf(rows[0])).toEqual({
        reason: "The MOA holds no attorney seal.",
        status: "returned",
      });
    }));

  it("sends one cleared notice without a reason", () =>
    withTestDatabase(async (suite) => {
      const seed = await seedWorkflow(suite.db);
      const folder = await suite.run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence: await seedFolder(suite, seed),
        })
      );

      await suite.run(
        decideClearance({
          actor: seed.adviserActor,
          clearanceId: folder.id,
          decision: "clear",
          endsAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
          expectedRevision: 1,
          startsAt: new Date().toISOString(),
          supervisorName: "Robin Supervisor",
        })
      );

      const rows = await noticesFor(suite, "student_clearance_cleared");
      expect(rows).toHaveLength(1);
      expect(subjectOf(rows[0])).toBe("You are cleared to start OJT");
      expect(variablesOf(rows[0])).toEqual({ status: "cleared" });
    }));
});

describe("WAR notices", () => {
  it("names the week on a record and keeps the reason on a return", () =>
    withTestDatabase(async (suite) => {
      const seed = await seedLivePlacement(suite.db, { targetMinutes: 600 });
      const first = await signedWar(suite, seed, 0);

      await suite.run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 480,
          submissionId: first.submission.id,
        })
      );

      const recorded = await noticesFor(suite, "student_war_recorded");
      expect(recorded).toHaveLength(1);
      expect(subjectOf(recorded[0])).toBe("Your WAR for week 1 was recorded");
      expect(variablesOf(recorded[0])).toMatchObject({
        minutes: "480",
        status: "recorded",
        week: "1",
      });

      await suite.run(
        decideWar({
          actor: seed.adviserActor,
          decision: "return",
          reason: "The supervisor signature is missing.",
          submissionId: first.submission.id,
        })
      );

      const returned = await noticesFor(suite, "student_war_returned");
      expect(returned).toHaveLength(1);
      expect(subjectOf(returned[0])).toBe(
        "Your WAR for week 1 needs a correction"
      );
      expect(subjectOf(returned[0])).not.toContain("signature");
      expect(variablesOf(returned[0])).toEqual({
        reason: "The supervisor signature is missing.",
        status: "returned",
        week: "1",
      });
    }));
});

const reachedTarget = async (suite: TestSuite) => {
  const seed = await seedLivePlacement(suite.db, { targetMinutes: 600 });
  const war = await signedWar(suite, seed, 0);
  await suite.run(
    decideWar({
      actor: seed.adviserActor,
      decision: "record",
      recordedMinutes: 600,
      submissionId: war.submission.id,
    })
  );
  const narrative = await seedDocument(suite.db, {
    fileName: "narrative.pdf",
    ownerId: seed.placementId,
    ownerType: "placement",
    type: "narrative_report",
    uploadedById: seed.student.userId,
  });
  const submitted = await suite.run(
    submitNarrativeReport({
      actor: seed.student,
      documentId: narrative.id,
      placementId: seed.placementId,
    })
  );
  return { seed, submitted };
};

describe("Narrative notices", () => {
  it("sends a return with the reason and an acceptance with none", () =>
    withTestDatabase(async (suite) => {
      const { seed, submitted } = await reachedTarget(suite);

      await suite.run(
        decideNarrativeReport({
          actor: seed.adviserActor,
          decision: "return",
          reason: "The signed PEF is missing from the report.",
          submissionId: submitted.id,
        })
      );

      const returned = await noticesFor(suite, "student_narrative_returned");
      expect(returned).toHaveLength(1);
      expect(returned[0]?.userId).toBe(seed.student.userId);
      expect(subjectOf(returned[0])).toBe(
        "Your Narrative Report needs a correction"
      );
      expect(subjectOf(returned[0])).not.toContain("signed PEF");
      expect(variablesOf(returned[0])).toEqual({
        reason: "The signed PEF is missing from the report.",
        status: "returned",
      });

      const corrected = await seedDocument(suite.db, {
        fileName: "narrative-2.pdf",
        ownerId: seed.placementId,
        ownerType: "placement",
        type: "narrative_report",
        uploadedById: seed.student.userId,
      });
      const second = await suite.run(
        submitNarrativeReport({
          actor: seed.student,
          documentId: corrected.id,
          placementId: seed.placementId,
        })
      );
      await suite.run(
        decideNarrativeReport({
          actor: seed.adviserActor,
          decision: "accept",
          submissionId: second.id,
        })
      );

      const accepted = await noticesFor(suite, "student_narrative_accepted");
      expect(accepted).toHaveLength(1);
      expect(subjectOf(accepted[0])).toBe("Your Narrative Report was accepted");
      expect(variablesOf(accepted[0])).toEqual({ status: "accepted" });
      expect(variablesOf(accepted[0])).not.toHaveProperty("reason");
    }));
});

describe("offer expiry notice", () => {
  it("tells the student once when the offer expires", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const resume = await seedDocument(db, {
        fileName: "resume.pdf",
        ownerId: seed.profileId,
        ownerType: "student_profile",
        type: "resume",
        uploadedById: seed.student.userId,
      });
      const posting = await db.posting.create({
        data: {
          slug: uniqueSlug("posting"),
          applicationDeadline: new Date("2026-12-01T00:00:00.000Z"),
          companyId: seed.companyId,
          createdById: seed.adminActor.userId,
          description: "Assist the site engineer with the daily records.",
          endsAt: new Date("2027-03-01T00:00:00.000Z"),
          location: "Cebu City",
          programId: seed.programId,
          slots: 2,
          startsAt: new Date("2027-01-05T00:00:00.000Z"),
          status: "published",
          termId: seed.termId,
          title: "Site intern",
          workMode: "onsite",
        },
        select: { id: true },
      });
      const application = await db.application.create({
        data: {
          consentAt: new Date("2026-10-01T00:00:00.000Z"),
          postingId: posting.id,
          profileId: seed.profileId,
          resumeDocumentId: resume.id,
          status: "offered",
        },
        select: { id: true },
      });
      const offer = await db.offer.create({
        data: {
          applicationId: application.id,
          createdById: seed.adminActor.userId,
          responseDeadline: new Date("2026-11-10T00:00:00.000Z"),
          status: "open",
        },
        select: { id: true },
      });

      await run(
        expireOffers({ actor: seed.adminActor, now: now.toISOString() })
      );

      const rows = await noticesFor(suite, "student_offer_expired");
      expect(rows).toHaveLength(1);
      expect(rows[0]?.userId).toBe(seed.student.userId);
      expect(rows[0]?.relatedId).toBe(offer.id);
      expect(rows[0]?.relatedType).toBe("offer");
      expect(subjectOf(rows[0])).toBe("Your offer expired");
      expect(variablesOf(rows[0])).toEqual({ status: "expired" });
    }));
});
