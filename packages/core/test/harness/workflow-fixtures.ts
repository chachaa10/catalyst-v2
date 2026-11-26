import type { Database } from "@catalyst-v2/db";
import { RoleScope, UserRole } from "@catalyst-v2/db/generated";

import type { Actor } from "../../src/shared/actor";
import type { MinimumSeed } from "./fixtures";
import { seedMinimum } from "./fixtures";
import { createActor } from "./recruitment-fixtures";

export interface WorkflowSeed extends MinimumSeed {
  readonly applicationId: string;
  readonly companyId: string;
  readonly profileId: string;
  readonly student: Actor;
}

/** One applicant with the posting and the two ready files. No application yet. */
export interface ApplicantSeed extends MinimumSeed {
  readonly companyId: string;
  readonly endorsementDocumentId: string;
  readonly postingId: string;
  readonly profileId: string;
  readonly resumeDocumentId: string;
  readonly student: Actor;
  readonly studentId: string;
}

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

export const seedDocument = (
  db: Database,
  input: {
    fileName: string;
    ownerId: string;
    ownerType: string;
    type:
      | "company_acceptance"
      | "endorsement_letter"
      | "moa"
      | "narrative_report"
      | "resume"
      | "statement_of_co_responsibility"
      | "weekly_report";
    uploadedById: string;
  }
) =>
  db.document.create({
    data: {
      declaredType: "application/pdf",
      fileName: input.fileName,
      ownerId: input.ownerId,
      ownerType: input.ownerType,
      scanStatus: "ready",
      sizeBytes: 4096,
      storageKey: unique("storage"),
      type: input.type,
      uploadedById: input.uploadedById,
    },
    select: { id: true },
  });

/**
 * One student with a live enrollment, an accepted application, and a company.
 * The program target stays empty unless the caller sets it.
 */
export const seedApplicant = async (
  db: Database,
  options: { targetMinutes?: number } = {}
): Promise<ApplicantSeed> => {
  const school = await seedMinimum(db);
  if (options.targetMinutes !== undefined) {
    await db.program.update({
      data: { ojtTargetMinutes: options.targetMinutes },
      where: { id: school.programId },
    });
  }

  const company = await db.company.create({
    data: {
      address: `${unique("address")} Street, Cebu City`,
      contactEmail: `${unique("contact")}@test.local`,
      contactName: "Casey Contact",
      createdById: school.adminActor.userId,
      id: unique("company"),
      industry: "Construction",
      name: unique("Company"),
      status: "approved",
    },
    select: { id: true },
  });

  const student = await createActor(db, {
    name: "Sam Student",
    role: UserRole.STUDENT,
    scopeId: school.programId,
    scopeType: RoleScope.PROGRAM,
  });
  const studentId = String(Math.trunc(Math.random() * 90_000_000) + 10_000_000);
  const profile = await db.studentProfile.create({
    data: {
      email: `student-${studentId}@test.local`,
      firstName: "Sam",
      lastName: "Student",
      programId: school.programId,
      studentId,
      userId: student.userId,
      yearLevel: 4,
    },
    select: { id: true },
  });
  await db.courseEnrollment.create({
    data: {
      profileId: profile.id,
      sectionCourseId: school.sectionCourseId,
      termId: school.termId,
    },
  });

  const resume = await seedDocument(db, {
    fileName: "resume.pdf",
    ownerId: profile.id,
    ownerType: "student_profile",
    type: "resume",
    uploadedById: student.userId,
  });
  const endorsement = await seedDocument(db, {
    fileName: "endorsement.pdf",
    ownerId: profile.id,
    ownerType: "student_profile",
    type: "endorsement_letter",
    uploadedById: student.userId,
  });

  const posting = await db.posting.create({
    data: {
      applicationDeadline: new Date(Date.now() + 14 * 86_400_000),
      companyId: company.id,
      createdById: school.adminActor.userId,
      description: "Assist the site engineer with daily inspection records.",
      endsAt: new Date(Date.now() + 200 * 86_400_000),
      location: "Cebu City",
      programId: school.programId,
      slots: 2,
      startsAt: new Date(),
      status: "published",
      termId: school.termId,
      title: "Site intern",
      workMode: "onsite",
    },
    select: { id: true },
  });
  return {
    ...school,
    companyId: company.id,
    endorsementDocumentId: endorsement.id,
    postingId: posting.id,
    profileId: profile.id,
    resumeDocumentId: resume.id,
    student,
    studentId,
  };
};

/**
 * The same applicant with an accepted application.
 * The journey test starts from the apply command instead.
 */
export const seedWorkflow = async (
  db: Database,
  options: { targetMinutes?: number } = {}
): Promise<WorkflowSeed> => {
  const applicant = await seedApplicant(db, options);
  const application = await db.application.create({
    data: {
      consentAt: new Date(),
      endorsementDocumentId: applicant.endorsementDocumentId,
      postingId: applicant.postingId,
      profileId: applicant.profileId,
      resumeDocumentId: applicant.resumeDocumentId,
      status: "accepted",
    },
    select: { id: true },
  });
  return {
    ...applicant,
    applicationId: application.id,
  };
};

/** One live placement through the adviser clearance, without the folder flow. */
export const seedLivePlacement = async (
  db: Database,
  options: { targetMinutes?: number } = {}
): Promise<WorkflowSeed & { placementId: string }> => {
  const seed = await seedWorkflow(db, options);
  const enrollment = await db.courseEnrollment.findFirstOrThrow({
    select: { id: true },
    where: { profileId: seed.profileId },
  });
  const clearance = await db.placementClearance.create({
    data: {
      adviserId: seed.adviserActor.userId,
      applicationId: seed.applicationId,
      companyId: seed.companyId,
      enrollmentId: enrollment.id,
      status: "cleared",
    },
    select: { id: true },
  });
  const placement = await db.placement.create({
    data: {
      adviserId: seed.adviserActor.userId,
      clearanceId: clearance.id,
      companyId: seed.companyId,
      companyName: "Dela Cruz Trading",
      // A clearance placement keeps no course hours.
      courseHours: null,
      endsAt: new Date(Date.now() + 120 * 86_400_000),
      profileId: seed.profileId,
      programId: seed.programId,
      sectionCourseCode: "BSCE3A",
      sectionCourseId: seed.sectionCourseId,
      startsAt: new Date(Date.now() - 30 * 86_400_000),
      status: "active",
      studentName: "Sam Student",
      supervisorName: "Robin Supervisor",
      termId: seed.termId,
    },
    select: { id: true },
  });
  return { ...seed, placementId: placement.id };
};
