import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import { expireOffers } from "../src/modules/applications/applications.public";
import {
  listOjtTemplates,
  openOjtTemplate,
  publishOjtTemplate,
  readStudentPlacement,
  readWarWeek,
  listWarWeeks,
} from "../src/modules/placements/placements.public";
import { withTestDatabase } from "./harness/database";
import type { TestSuite } from "./harness/database";
import { uniqueSlug } from "./harness/fixtures";
import { seedLivePlacement } from "./harness/workflow-fixtures";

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

const week = (weeksFromStart: number) => {
  const weekStart = new Date(
    Date.UTC(2026, 8, 7) + weeksFromStart * 7 * 86_400_000
  );
  return {
    weekEnd: new Date(weekStart.getTime() + 6 * 86_400_000),
    weekNumber: weeksFromStart + 1,
    weekStart,
  };
};

interface WarSeed {
  readonly recordedMinutes: number;
  readonly reportId: string;
  readonly submissionId: string;
  readonly weekStart: Date;
}

/** One signed and recorded WAR, written straight to the tables. */
const seedRecordedWar = async (
  suite: TestSuite,
  seed: Awaited<ReturnType<typeof seedLivePlacement>>,
  input: {
    decidedById: string;
    draftText?: string;
    recordedMinutes: number;
    submittedById: string;
    weeksFromStart: number;
  }
): Promise<WarSeed> => {
  const { db } = suite;
  const dates = week(input.weeksFromStart);
  const document = await db.document.create({
    data: {
      declaredType: "application/pdf",
      fileName: `war-${dates.weekNumber}.pdf`,
      ownerId: seed.placementId,
      ownerType: "placement",
      scanStatus: "ready",
      sizeBytes: 2048,
      storageKey: `war-${seed.placementId}-${dates.weekNumber}`,
      type: "weekly_report",
      uploadedById: input.submittedById,
    },
    select: { id: true },
  });
  const report = await db.weeklyAccomplishmentReport.create({
    data: {
      placementId: seed.placementId,
      ...dates,
      ...(input.draftText
        ? {
            draft: {
              create: {
                supervisorName: "Robin Supervisor",
                days: {
                  create: [
                    {
                      accomplishments: input.draftText,
                      netMinutes: input.recordedMinutes,
                      workDate: dates.weekStart,
                    },
                  ],
                },
              },
            },
          }
        : {}),
    },
    select: { id: true },
  });
  const submission = await db.warSubmission.create({
    data: {
      contentSha256: `${dates.weekNumber}`.padStart(64, "a").slice(0, 64),
      decidedAt: new Date(dates.weekStart.getTime() + 3 * 86_400_000),
      decidedById: input.decidedById,
      documentId: document.id,
      placementId: seed.placementId,
      recordedMinutes: input.recordedMinutes,
      reportId: report.id,
      revision: 1,
      status: "recorded",
      submittedAt: new Date(dates.weekStart.getTime() + 2 * 86_400_000),
      submittedById: input.submittedById,
    },
    select: { id: true },
  });
  return {
    recordedMinutes: input.recordedMinutes,
    reportId: report.id,
    submissionId: submission.id,
    weekStart: dates.weekStart,
  };
};

const seedTemplate = (
  suite: TestSuite,
  seed: Awaited<ReturnType<typeof seedLivePlacement>>,
  input: {
    fileName: string;
    kind: "endorsement_letter" | "performance_evaluation_form";
  }
) => {
  const { db } = suite;
  return db.document.create({
    data: {
      declaredType: "application/pdf",
      fileName: input.fileName,
      ownerId: seed.sectionCourseId,
      ownerType: "section_course",
      scanStatus: "ready",
      sizeBytes: 1024,
      storageKey: `template-${input.fileName}`,
      type: "ojt_template",
      uploadedById: seed.adviserActor.userId,
    },
    select: { id: true },
  });
};

describe("placement reads against Postgres", () => {
  it("reads the own placement with the recorded hours", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      await seedRecordedWar(suite, seed, {
        decidedById: seed.adviserActor.userId,
        recordedMinutes: 480,
        submittedById: seed.student.userId,
        weeksFromStart: 0,
      });

      const placement = await run(
        readStudentPlacement({ actor: seed.student })
      );

      expect(placement.id).toBe(seed.placementId);
      expect(placement.hours).toEqual({
        recordedMinutes: 480,
        targetMinutes: 600,
      });
      expect(placement.pefOpen).toBe(false);
      expect(placement.adviserName).toBe("Ada Adviser");
      expect(placement.route).toBe("outside");
      expect(placement.status).toBe("active");
    }));

  it("gives the adviser the week summary and no draft text", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const war = await seedRecordedWar(suite, seed, {
        decidedById: seed.adviserActor.userId,
        draftText: "Cleaned 1 computer and filed 12 forms.",
        recordedMinutes: 480,
        submittedById: seed.student.userId,
        weeksFromStart: 0,
      });

      const weekView = await run(
        readWarWeek({ actor: seed.adviserActor, reportId: war.reportId })
      );
      const studentWeek = await run(
        readWarWeek({ actor: seed.student, reportId: war.reportId })
      );

      expect(weekView.id).toBe(war.reportId);
      expect(weekView.draftDays).toBeNull();
      expect(weekView.draft).toEqual({
        dayCount: 1,
        updatedAt: expect.any(String),
        weeklyMinutes: 480,
      });
      expect(weekView.status).toBe("recorded");
      expect(weekView.signedFile?.fileName).toBe("war-1.pdf");
      expect(studentWeek.draftDays?.[0]?.accomplishments).toBe(
        "Cleaned 1 computer and filed 12 forms."
      );
    }));

  it("keeps another student out of the rows", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const war = await seedRecordedWar(suite, seed, {
        decidedById: seed.adviserActor.userId,
        recordedMinutes: 480,
        submittedById: seed.student.userId,
        weeksFromStart: 0,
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
          firstName: "Other",
          lastName: "Student",
          programId: seed.programId,
          studentId: "12345001",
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
      const otherStudent = {
        assignmentId: assignment.id,
        role: "student" as const,
        scopeId: seed.programId,
        scopeType: "program" as const,
        userId: strangerId,
      };

      const warRead = await run(
        codeOf(
          listWarWeeks({ actor: otherStudent, placementId: seed.placementId })
        )
      );
      const weekRead = await run(
        codeOf(readWarWeek({ actor: otherStudent, reportId: war.reportId }))
      );

      expect(warRead).toBe("NOT_FOUND");
      expect(weekRead).toBe("NOT_FOUND");
    }));

  it("keeps the PEF closed below the target and opens it at the target", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const pef = await seedTemplate(suite, seed, {
        fileName: "pef-v1.pdf",
        kind: "performance_evaluation_form",
      });
      await run(
        publishOjtTemplate({
          actor: seed.adviserActor,
          documentId: pef.id,
          instructions: "The adviser signs first, then the supervisor.",
          kind: "performance_evaluation_form",
          sectionCourseId: seed.sectionCourseId,
        })
      );
      await seedRecordedWar(suite, seed, {
        decidedById: seed.adviserActor.userId,
        recordedMinutes: 480,
        submittedById: seed.student.userId,
        weeksFromStart: 0,
      });

      const closed = await run(
        messageOf(
          openOjtTemplate({
            actor: seed.student,
            kind: "performance_evaluation_form",
          })
        )
      );
      expect(closed).toContain("do not reach the program target");
      expect(closed).toContain("8 h");

      await seedRecordedWar(suite, seed, {
        decidedById: seed.adviserActor.userId,
        recordedMinutes: 120,
        submittedById: seed.student.userId,
        weeksFromStart: 1,
      });
      const opened = await run(
        openOjtTemplate({
          actor: seed.student,
          kind: "performance_evaluation_form",
        })
      );

      expect(opened.expiresIn).toBe(300);
      expect(opened.version).toBe(1);
      expect(opened.storageKey).toBe("template-pef-v1.pdf");
      const placement = await run(
        readStudentPlacement({ actor: seed.student })
      );
      expect(placement.hours.recordedMinutes).toBe(600);
      expect(placement.pefOpen).toBe(true);
    }));

  it("keeps the latest template version and hides the retired one", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const first = await seedTemplate(suite, seed, {
        fileName: "endorsement-v1.pdf",
        kind: "endorsement_letter",
      });
      const second = await seedTemplate(suite, seed, {
        fileName: "endorsement-v2.pdf",
        kind: "endorsement_letter",
      });

      const published = await run(
        publishOjtTemplate({
          actor: seed.adviserActor,
          documentId: first.id,
          instructions:
            "The adviser signs the endorsement before the student applies.",
          kind: "endorsement_letter",
          sectionCourseId: seed.sectionCourseId,
        })
      );
      const next = await run(
        publishOjtTemplate({
          actor: seed.adviserActor,
          documentId: second.id,
          instructions:
            "The adviser signs the endorsement before the student applies.",
          kind: "endorsement_letter",
          sectionCourseId: seed.sectionCourseId,
        })
      );

      expect(published.version).toBe(1);
      expect(next.version).toBe(2);
      const rows = await run(listOjtTemplates({ actor: seed.student }));
      expect(rows).toHaveLength(1);
      expect(rows[0]?.version).toBe(2);
      expect(rows[0]?.label).toBe("Endorsement letter");
      const retired = await db.ojtTemplate.findFirst({
        select: { retiredAt: true, version: true },
        where: { version: 1 },
      });
      expect(retired?.retiredAt).not.toBeNull();
      const opened = await run(
        openOjtTemplate({ actor: seed.student, kind: "endorsement_letter" })
      );
      expect(opened.version).toBe(2);
      expect(opened.fileName).toBe("endorsement-v2.pdf");
      const audits = await db.auditEvent.findMany({
        where: { action: "ojt_template.publish" },
      });
      expect(audits).toHaveLength(2);
    }));
});

describe("offer expiry against Postgres", () => {
  it("expires the past offer, returns the application, and keeps the rest", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const now = new Date("2026-11-20T00:00:00.000Z");
      const resume = await db.document.create({
        data: {
          declaredType: "application/pdf",
          fileName: "resume.pdf",
          ownerId: seed.profileId,
          ownerType: "student_profile",
          scanStatus: "ready",
          sizeBytes: 2048,
          storageKey: `resume-${seed.profileId}`,
          type: "resume",
          uploadedById: seed.student.userId,
        },
        select: { id: true },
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
      const due = await db.offer.create({
        data: {
          applicationId: application.id,
          createdById: seed.adminActor.userId,
          responseDeadline: new Date("2026-11-10T00:00:00.000Z"),
          status: "open",
        },
        select: { id: true },
      });
      const secondPosting = await db.posting.create({
        data: {
          slug: uniqueSlug("posting"),
          applicationDeadline: new Date("2026-12-05T00:00:00.000Z"),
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
          title: "Site intern two",
          workMode: "onsite",
        },
        select: { id: true },
      });
      const liveApplication = await db.application.create({
        data: {
          consentAt: new Date("2026-10-02T00:00:00.000Z"),
          postingId: secondPosting.id,
          profileId: seed.profileId,
          resumeDocumentId: resume.id,
          status: "offered",
        },
        select: { id: true },
      });
      const live = await db.offer.create({
        data: {
          applicationId: liveApplication.id,
          createdById: seed.adminActor.userId,
          responseDeadline: new Date("2026-12-10T00:00:00.000Z"),
          status: "open",
        },
        select: { id: true },
      });

      const outcome = await run(
        expireOffers({ actor: seed.adminActor, now: now.toISOString() })
      );

      expect(outcome.expired).toBe(1);
      expect(outcome.offers[0]?.offerId).toBe(due.id);
      expect(outcome.offers[0]?.applicationStatus).toBe("shortlisted");
      const expiredOffer = await db.offer.findUniqueOrThrow({
        select: { status: true },
        where: { id: due.id },
      });
      expect(expiredOffer.status).toBe("expired");
      const moved = await db.application.findUniqueOrThrow({
        select: { nextStepAt: true, status: true },
        where: { id: application.id },
      });
      expect(moved).toEqual({ nextStepAt: null, status: "shortlisted" });
      const untouched = await db.offer.findUniqueOrThrow({
        select: { status: true },
        where: { id: live.id },
      });
      expect(untouched.status).toBe("open");
      const audits = await db.auditEvent.findMany({
        select: { actorRole: true, targetId: true },
        where: { action: "offer.expire" },
      });
      expect(audits).toEqual([{ actorRole: "admin", targetId: due.id }]);
    }));

  it("keeps the sweep away from an adviser", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });

      const outcome = await run(
        codeOf(expireOffers({ actor: seed.adviserActor }))
      );

      expect(outcome).toBe("FORBIDDEN");
      expect(
        await db.auditEvent.count({ where: { action: "offer.expire" } })
      ).toBe(0);
    }));
});
