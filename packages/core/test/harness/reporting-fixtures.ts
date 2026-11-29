import type { Database } from "@catalyst-v2/db";
import { RoleScope, UserRole, UserState } from "@catalyst-v2/db/generated";

import type { Actor } from "../../src/shared/actor";
import type { MinimumSeed } from "./fixtures";
import { uniqueSlug } from "./fixtures";

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

export interface ReportingSeed extends MinimumSeed {
  readonly applicationId: string;
  readonly companyId: string;
  readonly documentId: string;
  readonly placementId: string;
  readonly profileId: string;
  readonly secondPlacementId: string;
  readonly studentActor: Actor;
}

const createDocument = async (
  db: Database,
  input: {
    ownerId: string;
    ownerType: string;
    type: "completion_form" | "resume" | "weekly_report";
    uploadedById: string;
  }
): Promise<string> => {
  const document = await db.document.create({
    data: {
      declaredType: "application/pdf",
      fileName: `${input.type}.pdf`,
      ownerId: input.ownerId,
      ownerType: input.ownerType,
      sizeBytes: 1024,
      storageKey: unique("storage"),
      type: input.type,
      uploadedById: input.uploadedById,
    },
  });
  return document.id;
};

const createPlacement = async (
  db: Database,
  input: {
    adviserId: string;
    applicationId: string;
    companyId: string;
    courseHours: number;
    endsAt: Date;
    profileId: string;
    programId: string;
    sectionCourseCode: string;
    sectionCourseId: string;
    startsAt: Date;
    status: "active" | "completed";
    studentName: string;
    termId: string;
  }
): Promise<string> => {
  const placement = await db.placement.create({
    data: {
      adviserId: input.adviserId,
      applicationId: input.applicationId,
      companyId: input.companyId,
      companyName: "Dela Cruz Trading",
      courseHours: input.courseHours,
      endsAt: input.endsAt,
      programId: input.programId,
      profileId: input.profileId,
      sectionCourseCode: input.sectionCourseCode,
      sectionCourseId: input.sectionCourseId,
      startsAt: input.startsAt,
      status: input.status,
      studentName: input.studentName,
      supervisorName: "Rina Reyes",
      termId: input.termId,
    },
  });
  return placement.id;
};

/**
 * One student, one approved company, one posting, two placements, and the
 * hours and evaluation rows that the five reports read.
 */
export const seedReporting = async (
  db: Database,
  seed: MinimumSeed
): Promise<ReportingSeed> => {
  const userId = unique("student-user");
  await db.user.create({
    data: {
      email: `${unique("student")}@test.local`,
      emailVerified: true,
      id: userId,
      name: "Ana Cruz",
      state: UserState.active,
    },
  });
  const assignment = await db.userRoleAssignment.create({
    data: {
      grantedBy: seed.adminActor.userId,
      role: UserRole.STUDENT,
      scopeId: seed.sectionId,
      scopeType: RoleScope.SECTION,
      userId,
    },
  });
  const studentActor: Actor = {
    assignmentId: assignment.id,
    role: "student",
    scopeId: seed.sectionId,
    scopeType: "section",
    userId,
  };
  const profile = await db.studentProfile.create({
    data: {
      email: `${unique("student-profile")}@test.local`,
      firstName: "Ana",
      lastName: "Cruz",
      programId: seed.programId,
      studentId: "12345678",
      userId,
      yearLevel: 3,
    },
  });
  await db.courseEnrollment.create({
    data: {
      profileId: profile.id,
      sectionCourseId: seed.sectionCourseId,
      termId: seed.termId,
    },
  });
  const company = await db.company.create({
    data: {
      slug: uniqueSlug("company"),
      address: "12 Rizal Street",
      contactEmail: `${unique("company")}@test.local`,
      contactName: "Rina Reyes",
      createdById: seed.adminActor.userId,
      industry: "Retail",
      name: `Dela Cruz Trading ${unique("co")}`,
      status: "approved",
    },
  });
  const posting = await db.posting.create({
    data: {
      slug: uniqueSlug("posting"),
      applicationDeadline: new Date("2026-07-30T00:00:00.000Z"),
      companyId: company.id,
      conditions: null,
      createdById: seed.adminActor.userId,
      description: "A retail internship.",
      endsAt: new Date("2026-12-01T00:00:00.000Z"),
      location: "San Pablo",
      programId: seed.programId,
      slots: 3,
      startsAt: new Date("2026-08-01T00:00:00.000Z"),
      status: "published",
      termId: seed.termId,
      title: "Retail assistant",
      workMode: "onsite",
    },
  });
  const documentId = await createDocument(db, {
    ownerId: profile.id,
    ownerType: "student",
    type: "resume",
    uploadedById: userId,
  });
  const application = await db.application.create({
    data: {
      consentAt: new Date(),
      coverLetterDocumentId: null,
      postingId: posting.id,
      profileId: profile.id,
      resumeDocumentId: documentId,
      status: "offered",
    },
  });
  const secondPosting = await db.posting.create({
    data: {
      slug: uniqueSlug("posting"),
      applicationDeadline: new Date("2026-07-30T00:00:00.000Z"),
      companyId: company.id,
      createdById: seed.adminActor.userId,
      description: "A second retail internship.",
      endsAt: new Date("2026-12-01T00:00:00.000Z"),
      location: "San Pablo",
      programId: seed.programId,
      slots: 3,
      startsAt: new Date("2026-08-01T00:00:00.000Z"),
      status: "published",
      termId: seed.termId,
      title: "Retail associate",
      workMode: "onsite",
    },
  });
  const secondApplication = await db.application.create({
    data: {
      consentAt: new Date(),
      coverLetterDocumentId: null,
      postingId: secondPosting.id,
      profileId: profile.id,
      resumeDocumentId: documentId,
      status: "offered",
    },
  });
  const placementId = await createPlacement(db, {
    adviserId: seed.adviserActor.userId,
    applicationId: application.id,
    companyId: company.id,
    courseHours: 300,
    // The live placement ends inside the home 14 day near end window.
    endsAt: new Date("2026-11-30T00:00:00.000Z"),
    profileId: profile.id,
    programId: seed.programId,
    sectionCourseCode: "BSCE3A OJT",
    sectionCourseId: seed.sectionCourseId,
    startsAt: new Date("2026-08-01T00:00:00.000Z"),
    status: "active",
    studentName: "Ana Cruz",
    termId: seed.termId,
  });
  const secondPlacementId = await createPlacement(db, {
    adviserId: seed.adviserActor.userId,
    applicationId: secondApplication.id,
    companyId: company.id,
    courseHours: 300,
    endsAt: new Date("2026-12-20T00:00:00.000Z"),
    profileId: profile.id,
    programId: seed.programId,
    sectionCourseCode: "BSCE3A OJT",
    sectionCourseId: seed.sectionCourseId,
    startsAt: new Date("2026-08-01T00:00:00.000Z"),
    status: "completed",
    studentName: "Ana Cruz",
    termId: seed.termId,
  });
  const reportDocumentId = await createDocument(db, {
    ownerId: placementId,
    ownerType: "placement",
    type: "weekly_report",
    uploadedById: userId,
  });
  await db.weeklyReport.create({
    data: {
      approvedHours: 60,
      documentId: reportDocumentId,
      placementId,
      status: "approved",
      weekEnd: new Date("2026-08-08T00:00:00.000Z"),
      weekStart: new Date("2026-08-02T00:00:00.000Z"),
    },
  });
  const pendingReportDocumentId = await createDocument(db, {
    ownerId: placementId,
    ownerType: "placement",
    type: "weekly_report",
    uploadedById: userId,
  });
  await db.weeklyReport.create({
    data: {
      approvedHours: 0,
      documentId: pendingReportDocumentId,
      placementId,
      status: "submitted",
      weekEnd: new Date("2026-08-15T00:00:00.000Z"),
      weekStart: new Date("2026-08-09T00:00:00.000Z"),
    },
  });
  await db.evaluation.create({
    data: {
      evaluatorId: seed.adviserActor.userId,
      evaluatorRole: "employer",
      placementId,
      status: "submitted",
      submittedAt: new Date("2026-12-01T00:00:00.000Z"),
      summaryScore: 4.5,
    },
  });
  await db.evaluation.create({
    data: {
      evaluatorId: seed.adviserActor.userId,
      evaluatorRole: "adviser",
      placementId,
      status: "draft",
    },
  });
  await db.completion.create({
    data: { placementId, status: "pending" },
  });
  await db.completion.create({
    data: { placementId: secondPlacementId, status: "completed" },
  });
  return {
    ...seed,
    applicationId: application.id,
    companyId: company.id,
    documentId: reportDocumentId,
    placementId,
    profileId: profile.id,
    secondPlacementId,
    studentActor,
  };
};

/** A second program with no records. It proves the report filter. */
export const seedSecondProgram = async (
  db: Database,
  institutionId: string
): Promise<string> => {
  const program = await db.program.create({
    data: {
      code: "BSA",
      id: unique("program"),
      institutionId,
      name: "BS Accountancy",
      ojtStartYear: 4,
    },
  });
  return program.id;
};
