import type { Database } from "@catalyst-v2/db";
import { RoleScope, UserRole } from "@catalyst-v2/db/generated";

import type { Actor } from "../../src/shared/actor";
import type { MinimumSeed } from "./fixtures";
import { seedMinimum, uniqueSlug } from "./fixtures";
import type { RecruitmentSeed } from "./recruitment-fixtures";
import {
  approveRecruitment,
  createActor,
  seedRecruitment,
} from "./recruitment-fixtures";

export interface ApplicationSeed {
  readonly applicationId: string | null;
  readonly endorsementDocumentId: string;
  readonly postingId: string;
  readonly profileId: string;
  readonly recruitment: RecruitmentSeed;
  readonly resumeDocumentId: string;
  readonly school: MinimumSeed;
  readonly student: Actor;
}

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

const documentFor = (
  db: Database,
  input: {
    fileName: string;
    ownerId: string;
    storageKey: string;
    type: "endorsement_letter" | "resume";
    uploadedById: string;
  }
) =>
  db.document.create({
    data: {
      declaredType: "application/pdf",
      fileName: input.fileName,
      ownerId: input.ownerId,
      ownerType: "student_profile",
      scanStatus: "ready",
      sizeBytes: 2048,
      storageKey: input.storageKey,
      type: input.type,
      uploadedById: input.uploadedById,
    },
    select: { id: true },
  });

/** One student with a profile, an enrollment, the two files, and a posting. */
export const seedApplication = async (
  db: Database,
  options: { applicationStatus?: "submitted"; slots?: number } = {}
): Promise<ApplicationSeed> => {
  const school = await seedMinimum(db);
  const recruitment = await seedRecruitment(db);
  await approveRecruitment(db, recruitment);

  const posting = await db.posting.create({
    data: {
      slug: uniqueSlug("posting"),
      applicationDeadline: new Date(Date.now() + 14 * 86_400_000),
      companyId: recruitment.companyId,
      createdById: recruitment.employerActor.userId,
      description: "Assist the site engineer with daily inspection records.",
      endsAt: new Date(Date.now() + 120 * 86_400_000),
      location: "Cebu City",
      programId: school.programId,
      publishedAt: new Date(),
      slots: options.slots ?? 2,
      startsAt: new Date(Date.now() + 30 * 86_400_000),
      status: "published",
      termId: school.termId,
      title: "Site intern",
      workMode: "onsite",
    },
    select: { id: true },
  });

  const student = await createActor(db, {
    name: "Sam Student",
    role: UserRole.STUDENT,
    scopeId: school.programId,
    scopeType: RoleScope.PROGRAM,
  });
  const profile = await db.studentProfile.create({
    data: {
      firstName: "Sam",
      lastName: "Student",
      programId: school.programId,
      studentId: String(Math.trunc(Math.random() * 90_000_000) + 10_000_000),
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

  const resume = await documentFor(db, {
    fileName: "resume.pdf",
    ownerId: profile.id,
    storageKey: unique("storage"),
    type: "resume",
    uploadedById: student.userId,
  });
  const endorsement = await documentFor(db, {
    fileName: "endorsement.pdf",
    ownerId: profile.id,
    storageKey: unique("storage"),
    type: "endorsement_letter",
    uploadedById: student.userId,
  });

  const application = options.applicationStatus
    ? await db.application.create({
        data: {
          consentAt: new Date(),
          endorsementDocumentId: endorsement.id,
          postingId: posting.id,
          profileId: profile.id,
          resumeDocumentId: resume.id,
          status: options.applicationStatus,
        },
        select: { id: true },
      })
    : null;

  return {
    applicationId: application?.id ?? null,
    endorsementDocumentId: endorsement.id,
    postingId: posting.id,
    profileId: profile.id,
    recruitment,
    resumeDocumentId: resume.id,
    school,
    student,
  };
};
