import type { Database } from "@catalyst-v2/db";

import type { Actor } from "../../src/shared/actor";
import type { MinimumSeed } from "./fixtures";
import { seedMinimum, uniqueSlug } from "./fixtures";

export type SeededEvaluation = "adviser" | "employer";

export interface PlacementSeed extends MinimumSeed {
  readonly adviserEvaluationId: string | null;
  readonly companyId: string;
  readonly employerEvaluationId: string | null;
  readonly inactiveAdviserActor: Actor;
  readonly nextAdviserActor: Actor;
  readonly placementId: string;
  readonly profileId: string;
  readonly studentUserId: string;
}

export interface PlacementOptions {
  /** Approved weekly report hours. The default is zero. */
  approvedHours?: number;
  /** The copied course hours. The practicum course holds 300. */
  courseHours?: number;
  /** The evaluations that reach the submitted state. */
  evaluations?: SeededEvaluation[];
  status?: "active" | "completed" | "ended";
}

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

const createAccount = async (
  db: Database,
  input: {
    name: string;
    role: "ADVISER" | "STUDENT";
    sectionId: string;
  }
): Promise<Actor> => {
  const userId = unique("user");
  await db.user.create({
    data: {
      email: `${userId}@test.local`,
      emailVerified: true,
      id: userId,
      name: input.name,
      state: "active",
    },
  });
  const assignment = await db.userRoleAssignment.create({
    data: {
      grantedBy: userId,
      role: input.role,
      scopeId: input.sectionId,
      scopeType: "SECTION",
      userId,
    },
  });
  return {
    assignmentId: assignment.id,
    role: input.role === "ADVISER" ? "adviser" : "student",
    scopeId: input.sectionId,
    scopeType: "section",
    userId,
  };
};

/**
 * One placement with the rows that its actions read.
 * The seed holds a second active adviser and a deactivated adviser.
 */
export const seedPlacement = async (
  db: Database,
  options: PlacementOptions = {}
): Promise<PlacementSeed> => {
  const seed = await seedMinimum(db);
  const student = await createAccount(db, {
    name: "Sam Student",
    role: "STUDENT",
    sectionId: seed.sectionId,
  });
  const profile = await db.studentProfile.create({
    data: {
      firstName: "Sam",
      lastName: "Student",
      programId: seed.programId,
      state: "active",
      studentId: String(Math.trunc(Math.random() * 90_000_000) + 10_000_000),
      userId: student.userId,
      yearLevel: 3,
    },
  });

  const company = await db.company.create({
    data: {
      slug: uniqueSlug("company"),
      address: `${unique("address")} Street`,
      contactEmail: `${unique("contact")}@test.local`,
      contactName: "Casey Contact",
      createdById: seed.adminActor.userId,
      id: unique("company"),
      industry: "Construction",
      name: unique("Company"),
      status: "approved",
    },
  });

  const resume = await db.document.create({
    data: {
      declaredType: "application/pdf",
      fileName: "resume.pdf",
      ownerId: profile.id,
      ownerType: "student_profile",
      sizeBytes: 1024,
      storageKey: unique("storage"),
      type: "resume",
      uploadedById: student.userId,
    },
  });

  const posting = await db.posting.create({
    data: {
      slug: uniqueSlug("posting"),
      applicationDeadline: new Date("2026-07-01T00:00:00.000Z"),
      companyId: company.id,
      createdById: seed.adminActor.userId,
      description: "Site work.",
      endsAt: new Date("2026-12-01T00:00:00.000Z"),
      location: "Cebu City",
      programId: seed.programId,
      slots: 1,
      startsAt: new Date("2026-08-01T00:00:00.000Z"),
      status: "published",
      termId: seed.termId,
      title: "Site intern",
      workMode: "onsite",
    },
  });

  const application = await db.application.create({
    data: {
      consentAt: new Date("2026-06-01T00:00:00.000Z"),
      postingId: posting.id,
      profileId: profile.id,
      resumeDocumentId: resume.id,
      status: "accepted",
    },
  });

  const placementId = unique("placement");
  await db.placement.create({
    data: {
      adviserId: seed.adviserActor.userId,
      applicationId: application.id,
      companyId: company.id,
      companyName: company.name,
      courseHours: options.courseHours ?? 300,
      endsAt: new Date("2026-12-01T00:00:00.000Z"),
      id: placementId,
      profileId: profile.id,
      programId: seed.programId,
      sectionCourseCode: "BSCE3A",
      sectionCourseId: seed.sectionCourseId,
      startsAt: new Date("2026-08-01T00:00:00.000Z"),
      status: options.status ?? "active",
      studentName: "Sam Student",
      supervisorName: "Robin Supervisor",
      termId: seed.termId,
    },
  });

  const evaluationIds = await Promise.all(
    (options.evaluations ?? []).map(async (role) => {
      const evaluation = await db.evaluation.create({
        data: {
          evaluatorId:
            role === "employer"
              ? seed.adminActor.userId
              : seed.adviserActor.userId,
          evaluatorRole: role,
          placementId,
          status: "submitted",
          submittedAt: new Date("2026-11-20T00:00:00.000Z"),
        },
      });
      return [role, evaluation.id] as const;
    })
  );
  const employerEvaluationId =
    evaluationIds.find(([role]) => role === "employer")?.[1] ?? null;
  const adviserEvaluationId =
    evaluationIds.find(([role]) => role === "adviser")?.[1] ?? null;

  if ((options.approvedHours ?? 0) > 0) {
    const report = await db.document.create({
      data: {
        declaredType: "application/pdf",
        fileName: "week-1.pdf",
        ownerId: placementId,
        ownerType: "placement",
        sizeBytes: 2048,
        storageKey: unique("storage"),
        type: "weekly_report",
        uploadedById: student.userId,
      },
    });
    await db.weeklyReport.create({
      data: {
        approvedHours: options.approvedHours,
        documentId: report.id,
        placementId,
        status: "approved",
        weekEnd: new Date("2026-08-09T00:00:00.000Z"),
        weekStart: new Date("2026-08-03T00:00:00.000Z"),
      },
    });
  }

  const nextAdviserActor = await createAccount(db, {
    name: "Nina Next",
    role: "ADVISER",
    sectionId: seed.sectionId,
  });
  const inactiveAdviserActor = await createAccount(db, {
    name: "Ivan Inactive",
    role: "ADVISER",
    sectionId: seed.sectionId,
  });
  await db.user.update({
    data: {
      deactivatedAt: new Date("2026-10-01T00:00:00.000Z"),
      state: "deactivated",
    },
    where: { id: inactiveAdviserActor.userId },
  });

  return {
    ...seed,
    adviserEvaluationId,
    companyId: company.id,
    employerEvaluationId,
    inactiveAdviserActor,
    nextAdviserActor,
    placementId,
    profileId: profile.id,
    studentUserId: student.userId,
  };
};
