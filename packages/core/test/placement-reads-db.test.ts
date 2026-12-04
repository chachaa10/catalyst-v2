import { expireOffers } from "@core/modules/applications/applications.public";
import {
  listOjtTemplates,
  openOjtTemplate,
  publishOjtTemplate,
  readStudentPlacement,
  readWarWeek,
  listWarWeeks,
} from "@core/modules/placements/placements.public";
import { withTestDatabase } from "@core/test/harness/database";
import type { TestSuite } from "@core/test/harness/database";
import { uniqueSlug } from "@core/test/harness/minimum.fixture";
import { seedLivePlacement } from "@core/test/harness/workflow.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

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
) => {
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

  const reportData = {
    placementId: seed.placementId,
    ...dates,
  };

  if (
    input.draftText !== null &&
    input.draftText !== undefined &&
    input.draftText !== ""
  ) {
    Object.assign(reportData, {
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
    });
  }

  const report = await db.weeklyAccomplishmentReport.create({
    data: reportData,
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

const seedTemplate = async (
  suite: TestSuite,
  seed: Awaited<ReturnType<typeof seedLivePlacement>>,
  input: {
    fileName: string;
    kind: "endorsement_letter" | "performance_evaluation_form";
  }
) => {
  const { db } = suite;

  return await db.document.create({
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
  it("reads the own placement with the recorded hours", async () => {
    await withTestDatabase(async (suite) => {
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

      expect({
        adviserName: placement.adviserName,
        hours: placement.hours,
        id: placement.id,
        pefOpen: placement.pefOpen,
        route: placement.route,
        status: placement.status,
      }).toStrictEqual({
        adviserName: "Ada Adviser",
        hours: { recordedMinutes: 480, targetMinutes: 600 },
        id: seed.placementId,
        pefOpen: false,
        route: "outside",
        status: "active",
      });
    });
  });

  it("gives the adviser the week summary and no draft text", async () => {
    await withTestDatabase(async (suite) => {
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

      expect({
        draft: weekView.draft,
        draftDays: weekView.draftDays,
        fileName: weekView.signedFile?.fileName,
        id: weekView.id,
        status: weekView.status,
        studentAccomplishments: studentWeek.draftDays?.[0]?.accomplishments,
      }).toMatchObject({
        draft: { dayCount: 1, weeklyMinutes: 480 },
        draftDays: null,
        fileName: "war-1.pdf",
        id: war.reportId,
        status: "recorded",
        studentAccomplishments: "Cleaned 1 computer and filed 12 forms.",
      });
      expect(weekView.draft?.updatedAt).toBeTypeOf("string");
    });
  });

  it("keeps another student out of the rows", async () => {
    await withTestDatabase(async (suite) => {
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
    });
  });

  it("keeps the PEF closed below the target and opens it at the target", async () => {
    await withTestDatabase(async (suite) => {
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

      expect({
        hasTargetMessage: closed.includes("do not reach the program target"),
        hasHours: closed.includes("8 h"),
      }).toStrictEqual({ hasHours: true, hasTargetMessage: true });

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

      expect({
        expiresIn: opened.expiresIn,
        storageKey: opened.storageKey,
        version: opened.version,
      }).toStrictEqual({
        expiresIn: 300,
        storageKey: "template-pef-v1.pdf",
        version: 1,
      });

      const placement = await run(
        readStudentPlacement({ actor: seed.student })
      );

      expect({
        recordedMinutes: placement.hours.recordedMinutes,
        pefOpen: placement.pefOpen,
      }).toStrictEqual({ pefOpen: true, recordedMinutes: 600 });
    });
  });

  it("keeps the latest template version and hides the retired one", async () => {
    await withTestDatabase(async (suite) => {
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

      const rows = await run(listOjtTemplates({ actor: seed.student }));
      expect({
        publishedVersion: published.version,
        rows: rows.map((row) => ({ label: row.label, version: row.version })),
        nextVersion: next.version,
      }).toStrictEqual({
        nextVersion: 2,
        publishedVersion: 1,
        rows: [{ label: "Endorsement letter", version: 2 }],
      });

      const retired = await db.ojtTemplate.findFirst({
        select: { retiredAt: true, version: true },
        where: { version: 1 },
      });

      const opened = await run(
        openOjtTemplate({ actor: seed.student, kind: "endorsement_letter" })
      );

      expect({
        fileName: opened.fileName,
        retired: retired?.retiredAt !== null,
        version: opened.version,
      }).toStrictEqual({
        fileName: "endorsement-v2.pdf",
        retired: true,
        version: 2,
      });

      const audits = await db.auditEvent.findMany({
        where: { action: "ojt_template.publish" },
      });

      expect(audits).toHaveLength(2);
    });
  });
});

describe("offer expiry against Postgres", () => {
  it("expires the past offer, returns the application, and keeps the rest", async () => {
    await withTestDatabase(async (suite) => {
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

      const expiredOffer = await db.offer.findUniqueOrThrow({
        select: { status: true },
        where: { id: due.id },
      });

      const moved = await db.application.findUniqueOrThrow({
        select: { nextStepAt: true, status: true },
        where: { id: application.id },
      });

      const untouched = await db.offer.findUniqueOrThrow({
        select: { status: true },
        where: { id: live.id },
      });

      const audits = await db.auditEvent.findMany({
        select: { actorRole: true, targetId: true },
        where: { action: "offer.expire" },
      });

      expect({
        application: moved,
        audits,
        expired: outcome.expired,
        expiredOffer: expiredOffer.status,
        offers: outcome.offers.map((offer) => ({
          applicationStatus: offer.applicationStatus,
          offerId: offer.offerId,
        })),
        untouchedOffer: untouched.status,
      }).toStrictEqual({
        application: { nextStepAt: null, status: "shortlisted" },
        audits: [{ actorRole: "admin", targetId: due.id }],
        expired: 1,
        expiredOffer: "expired",
        offers: [{ applicationStatus: "shortlisted", offerId: due.id }],
        untouchedOffer: "open",
      });
    });
  });

  it("keeps the sweep away from an adviser", async () => {
    await withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });

      const outcome = await run(
        codeOf(expireOffers({ actor: seed.adviserActor }))
      );

      expect(outcome).toBe("FORBIDDEN");
      await expect(
        db.auditEvent.count({ where: { action: "offer.expire" } })
      ).resolves.toBe(0);
    });
  });
});
