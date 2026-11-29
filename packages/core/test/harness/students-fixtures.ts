import type { Database } from "@catalyst-v2/db";
import {
  ApplicationStatus,
  DocumentType,
  PlacementStatus,
  PostingStatus,
} from "@catalyst-v2/db/generated";

import type { MinimumSeed } from "./fixtures";
import { uniqueSlug } from "./fixtures";

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

/** A student ID that holds exactly 8 digits. */
export const studentId = () =>
  String(Math.floor(10_000_000 + Math.random() * 89_999_999));

export interface SeedStudentInput {
  readonly email?: string | null;
  readonly firstName?: string;
  readonly studentId?: string;
  readonly surname?: string;
  readonly yearLevel?: number;
}

export interface SeededStudent {
  readonly email: string | null;
  readonly id: string;
  readonly studentId: string;
}

/** Add one active student record with no account. */
export const seedStudent = async (
  db: Database,
  seed: MinimumSeed,
  input: SeedStudentInput = {}
): Promise<SeededStudent> => {
  const id = unique("profile");
  const value = input.studentId ?? studentId();
  const email = input.email === undefined ? `${id}@test.local` : input.email;
  await db.studentProfile.create({
    data: {
      email,
      firstName: input.firstName ?? "Nina",
      id,
      lastName: input.surname ?? "Student",
      programId: seed.programId,
      studentId: value,
      yearLevel: input.yearLevel ?? 3,
    },
  });
  return { email, id, studentId: value };
};

export interface SeedProgramInput {
  readonly code?: string;
  readonly name?: string;
  readonly ojtStartYear?: number;
}

/** Add one program next to the seeded one. An update test moves a student across. */
export const seedProgram = async (
  db: Database,
  seed: MinimumSeed,
  input: SeedProgramInput = {}
): Promise<string> => {
  const id = unique("program");
  await db.program.create({
    data: {
      code: input.code ?? "BSEE",
      id,
      institutionId: seed.institutionId,
      name: input.name ?? "BS Electrical Engineering",
      ojtStartYear: input.ojtStartYear ?? 4,
    },
  });
  return id;
};

export interface SeedSectionCourseInput {
  readonly courseCode?: string;
  readonly programId: string;
  readonly sectionCode?: string;
  readonly termId: string;
  readonly yearLevel?: number;
}

/** Add one open section course. The CSV row names it by code. */
export const seedSectionCourse = async (
  db: Database,
  seed: MinimumSeed,
  input: SeedSectionCourseInput
): Promise<string> => {
  const courseId = unique("course");
  await db.practicumCourse.create({
    data: {
      code: input.courseCode ?? "OJT",
      defaultHours: 300,
      id: courseId,
      name: "On-the-Job Training",
      programId: input.programId,
    },
  });
  const sectionId = unique("section");
  await db.section.create({
    data: {
      code: input.sectionCode ?? "BSCE4A",
      id: sectionId,
      programId: input.programId,
      termId: input.termId,
      yearLevel: input.yearLevel ?? 4,
    },
  });
  const sectionCourseId = unique("section-course");
  await db.sectionCourse.create({
    data: {
      adviserId: seed.adviserActor.userId,
      id: sectionCourseId,
      practicumCourseId: courseId,
      sectionId,
    },
  });
  return sectionCourseId;
};

/** Add one live placement. A second import must refuse the student row. */
export const seedLivePlacement = async (
  db: Database,
  seed: MinimumSeed,
  profileId: string
): Promise<string> => {
  const companyId = unique("company");
  await db.company.create({
    data: {
      slug: uniqueSlug("company"),
      address: "1 Test Street",
      contactEmail: `${companyId}@test.local`,
      contactName: "Ana Employer",
      createdById: seed.adminActor.userId,
      id: companyId,
      industry: "Construction",
      name: `Company ${companyId}`,
      status: "approved",
    },
  });
  const documentId = unique("document");
  await db.document.create({
    data: {
      declaredType: "application/pdf",
      fileName: "resume.pdf",
      id: documentId,
      ownerId: profileId,
      ownerType: "student",
      sizeBytes: 1024,
      storageKey: unique("storage"),
      type: DocumentType.resume,
      uploadedById: seed.adminActor.userId,
    },
  });
  const postingId = unique("posting");
  await db.posting.create({
    data: {
      slug: uniqueSlug("posting"),
      applicationDeadline: new Date("2026-09-01T00:00:00.000Z"),
      companyId,
      createdById: seed.adminActor.userId,
      description: "Site work.",
      endsAt: new Date("2026-12-20T00:00:00.000Z"),
      location: "Campus",
      programId: seed.programId,
      slots: 1,
      startsAt: new Date("2026-08-01T00:00:00.000Z"),
      status: PostingStatus.published,
      termId: seed.termId,
      title: "Site intern",
      workMode: "onsite",
      id: postingId,
    },
  });
  const applicationId = unique("application");
  await db.application.create({
    data: {
      consentAt: new Date("2026-08-01T00:00:00.000Z"),
      id: applicationId,
      postingId,
      profileId,
      resumeDocumentId: documentId,
      status: ApplicationStatus.accepted,
    },
  });
  const placementId = unique("placement");
  await db.placement.create({
    data: {
      adviserId: seed.adviserActor.userId,
      applicationId,
      companyId,
      companyName: "Company",
      courseHours: 300,
      endsAt: new Date("2026-12-20T00:00:00.000Z"),
      id: placementId,
      profileId,
      programId: seed.programId,
      sectionCourseCode: "BSCE3A OJT",
      sectionCourseId: seed.sectionCourseId,
      startsAt: new Date("2026-08-01T00:00:00.000Z"),
      status: PlacementStatus.active,
      studentName: "Nina Student",
      supervisorName: "Ana Employer",
      termId: seed.termId,
    },
  });
  return placementId;
};
