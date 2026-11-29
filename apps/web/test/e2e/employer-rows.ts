import { shortKey, slugify } from "@catalyst-v2/core/shared/keys";
/**
 * Ticket #40 rows for the Employer opening journey.
 *
 * The shared seed holds one company whose recruitment checks still wait, so a
 * published opening cannot start there. This file writes one synthetic
 * employer whose two checks are approved, with a draft opening, a published
 * opening that already holds applications, and one hosted student. The rows
 * use synthetic names and no real file. The shared seed stays untouched.
 */
import { createPrismaClient } from "@catalyst-v2/db";

import {
  DEFAULT_PASSWORD,
  hashPassword,
} from "../../../../packages/db/prisma/seed/password";
import { addDays, newId } from "../../../../packages/db/prisma/seed/utils";
import { adminCredentials, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { fixtures } from "./fixtures";

const db = createPrismaClient({
  DATABASE_URL: guardE2eDatabase(e2eDatabaseUrl()),
});

/**
 * Every call writes its own rows. One worker reuses this module for more than
 * one spec file, so a module-level key would repeat the employer email.
 */
const newRunKey = (): string => newId().slice(0, 8);

export interface EmployerOpeningRows {
  /** The draft opening that the employer edits, then publishes. */
  draftPostingId: string;
  email: string;
  /** The published opening that the first application locks. */
  lockedPostingId: string;
  /** The application in the review state. */
  offerApplicationId: string;
  offerStudentName: string;
  /** The application that the employer rejects. */
  rejectApplicationId: string;
  rejectStudentName: string;
  /** The student the school placed at this company. */
  hostedStudentName: string;
  companyName: string;
}

const firstSubordinateNumber = 95_000_000;

/** The program of the seeded section course. The seed keeps it for the first term. */
const seededProgramId = async (): Promise<string> => {
  const row = await db.sectionCourse.findUniqueOrThrow({
    select: { practicumCourse: { select: { programId: true } } },
    where: { id: fixtures().sectionCourse.id },
  });
  return row.practicumCourse.programId;
};

/**
 * One program for this run alone.
 *
 * A shared program lets the synthetic postings reach a seeded student. The
 * student offer journey reads the seeded programs, and a published synthetic
 * posting changes that list. The seeded programs also move in the table, so an
 * unordered `findFirst` reads whichever row the last update moved.
 */
const syntheticProgramId = async (): Promise<string> => {
  const seeded = await db.program.findUniqueOrThrow({
    select: {
      institutionId: true,
      ojtStartYear: true,
      ojtTargetMinutes: true,
    },
    where: { id: await seededProgramId() },
  });
  // One worker reuses this module for more than one spec file, so the code
  // must be unique for every call, not for every module load.
  const suffix = newId().slice(0, 8);
  const program = await db.program.create({
    data: {
      code: `syn40-${suffix}`,
      institutionId: seeded.institutionId,
      name: `Synthetic Employer Program ${suffix}`,
      ojtStartYear: seeded.ojtStartYear,
      ojtTargetMinutes: seeded.ojtTargetMinutes,
    },
    select: { id: true },
  });
  return program.id;
};

/** The company registration submission as it stands before the open state. */
export interface CompanyReviewState {
  decidedAt: Date | null;
  decidedById: string | null;
  decisionItem: string | null;
  decisionReason: string | null;
  status: "in_review" | "returned" | "approved" | "rejected";
  submissionId: string;
}

/**
 * Put the seeded company registration back in review.
 *
 * The auditor journey decides the seeded submission, and the employer gate then
 * names the next check. A test that needs the open company check writes it, and
 * `restoreCompanyRegistrationReview` puts the decision back. The table allows
 * one open or final submission for a request, so the row is changed, not added.
 */
export const openCompanyRegistrationReview =
  async (): Promise<CompanyReviewState> => {
    const request = await db.recruitmentReviewRequest.findFirstOrThrow({
      orderBy: { createdAt: "desc" },
      select: {
        submissions: {
          orderBy: { revision: "desc" },
          select: {
            decidedAt: true,
            decidedById: true,
            decisionItem: true,
            decisionReason: true,
            id: true,
            status: true,
          },
          take: 1,
        },
      },
      where: { companyId: fixtures().company.id, kind: "company_registration" },
    });
    const [latest] = request.submissions;
    if (!latest) {
      throw new Error("The seeded company holds no registration submission.");
    }
    await db.recruitmentSubmission.update({
      data: {
        decidedAt: null,
        decidedById: null,
        decisionItem: null,
        decisionReason: null,
        status: "in_review",
      },
      where: { id: latest.id },
    });
    return {
      decidedAt: latest.decidedAt,
      decidedById: latest.decidedById,
      decisionItem: latest.decisionItem,
      decisionReason: latest.decisionReason,
      status: latest.status,
      submissionId: latest.id,
    };
  };

/** Put the recorded decision back, so a later journey reads the same state. */
export const restoreCompanyRegistrationReview = async (
  state: CompanyReviewState
): Promise<void> => {
  await db.recruitmentSubmission.update({
    data: {
      decidedAt: state.decidedAt,
      decidedById: state.decidedById,
      decisionItem: state.decisionItem,
      decisionReason: state.decisionReason,
      status: state.status,
    },
    where: { id: state.submissionId },
  });
};

/** The program of one posting. The isolation test reads it. */
export const programOfPosting = async (postingId: string): Promise<string> => {
  const posting = await db.posting.findUniqueOrThrow({
    select: { programId: true },
    where: { id: postingId },
  });
  return posting.programId;
};

/** The program of one student profile. */
export const programOfStudent = async (profileId: string): Promise<string> => {
  const profile = await db.studentProfile.findUniqueOrThrow({
    select: { programId: true },
    where: { id: profileId },
  });
  return profile.programId;
};

/** Move the first program row, so an unordered pick would read the other one. */
export const touchSeededProgram = async (): Promise<void> => {
  const program = await db.program.findUniqueOrThrow({
    select: { id: true, name: true },
    where: { id: await seededProgramId() },
  });
  await db.program.update({
    data: { name: program.name },
    where: { id: program.id },
  });
};

const context = async () => {
  const admin = await db.user.findUniqueOrThrow({
    select: { id: true },
    where: { email: adminCredentials.email },
  });
  const adviser = await db.user.findUniqueOrThrow({
    select: { id: true },
    where: { email: "e2e.adviser@lcc.edu.ph" },
  });
  const programId = await syntheticProgramId();
  const term = await db.term.findFirstOrThrow({
    select: { id: true, state: true },
  });
  const sectionCourse = await db.sectionCourse.findFirstOrThrow({
    select: { id: true, section: { select: { code: true } } },
  });
  return {
    adminId: admin.id,
    adviserId: adviser.id,
    programId,
    sectionCourse,
    termId: term.id,
    termState: term.state,
  };
};

const nextStudentNumber = async (): Promise<number> => {
  const last = await db.studentProfile.findFirst({
    orderBy: { studentId: "desc" },
    select: { studentId: true },
    where: { studentId: { startsWith: "9" } },
  });
  return last ? Number(last.studentId) + 1 : firstSubordinateNumber;
};

const resumeOf = (profileId: string, ownerId: string) => ({
  declaredType: "application/pdf",
  detectedType: "application/pdf",
  fileName: "sample-resume.pdf",
  id: newId(),
  ownerId: profileId,
  ownerType: "student_profile",
  scanResult: "No threats found.",
  scanStatus: "ready" as const,
  sizeBytes: 90_000,
  storageKey: `files/2026/11/${newId()}`,
  type: "resume" as const,
  uploadedById: ownerId,
});

/**
 * Write one student with the account and the profile that the employer rows
 * read. No test signs in as this student.
 */
const createStudent = async (input: {
  adminId: string;
  gradeNumber: number;
  name: string;
  programId: string;
  runKey: string;
}): Promise<{ name: string; profileId: string }> => {
  const userId = newId();
  const profileId = newId();
  const email = `e2e.employer40.${input.gradeNumber}.${input.runKey}@lcc.edu.ph`;
  const passwordHash = await hashPassword(DEFAULT_PASSWORD);

  await db.user.create({
    data: {
      email,
      emailVerified: true,
      id: userId,
      name: input.name,
      state: "active",
    },
  });
  await db.account.create({
    data: {
      accountId: userId,
      id: newId(),
      password: passwordHash,
      providerId: "credential",
      userId,
    },
  });
  await db.userRoleAssignment.create({
    data: {
      grantedBy: input.adminId,
      id: newId(),
      role: "STUDENT",
      scopeId: input.programId,
      scopeType: "PROGRAM",
      userId,
    },
  });
  await db.studentProfile.create({
    data: {
      email,
      firstName: "Sample",
      id: profileId,
      lastName: input.name,
      programId: input.programId,
      studentId: String(input.gradeNumber),
      userId,
      yearLevel: 4,
    },
  });
  return { name: input.name, profileId };
};

/** One approved recruitment check for the company or for the membership. */
const approveCheck = async (input: {
  adminId: string;
  auditorId: string;
  companyId: string;
  kind: "company_registration" | "representative_authority";
  membershipId?: string;
  submittedById: string;
  companyName: string;
}): Promise<void> => {
  const now = new Date();
  const requestId = newId();
  await db.recruitmentReviewRequest.create({
    data: {
      ...(input.membershipId ? { membershipId: input.membershipId } : {}),
      assignedAt: addDays(now, -8),
      auditorId: input.auditorId,
      closedAt: addDays(now, -3),
      code: shortKey("rr"),
      companyId: input.companyId,
      createdAt: addDays(now, -9),
      id: requestId,
      kind: input.kind,
    },
  });
  await db.recruitmentSubmission.create({
    data: {
      companyName: input.companyName,
      decidedAt: addDays(now, -3),
      decidedById: input.auditorId,
      decisionReason: "The evidence matches the school record.",
      id: newId(),
      registrationNumber: "SEC-9040",
      requestId,
      revision: 1,
      status: "approved",
      submittedAt: addDays(now, -8),
      submittedById: input.submittedById,
    },
  });
};

/**
 * Write the synthetic employer, its two approved checks, one draft opening,
 * one published opening with two applications, and one hosted student.
 */
export const createEmployerOpening = async (): Promise<EmployerOpeningRows> => {
  const base = await context();
  const now = new Date();
  const runKey = newRunKey();
  const companyName = `Synthetic Review Company ${runKey}`;
  const employerEmail = `e2e.employer40.${runKey}@company.test`;
  const employerName = "Sample Employer";
  const employerId = newId();
  const companyId = newId();
  const membershipId = newId();
  const auditor = await db.user.findUniqueOrThrow({
    select: { id: true },
    where: { email: "e2e.auditor@lcc.edu.ph" },
  });
  const passwordHash = await hashPassword(DEFAULT_PASSWORD);

  await db.user.create({
    data: {
      email: employerEmail,
      emailVerified: true,
      id: employerId,
      name: employerName,
      state: "active",
    },
  });
  await db.account.create({
    data: {
      accountId: employerId,
      id: newId(),
      password: passwordHash,
      providerId: "credential",
      userId: employerId,
    },
  });
  await db.userRoleAssignment.create({
    data: {
      grantedBy: base.adminId,
      id: newId(),
      role: "EMPLOYER",
      scopeId: companyId,
      scopeType: "COMPANY",
      userId: employerId,
    },
  });
  await db.company.create({
    data: {
      address: "3F Synthetic Tower, Quezon City",
      approvedAt: addDays(now, -12),
      approvedById: base.adminId,
      contactEmail: employerEmail,
      contactName: employerName,
      createdById: employerId,
      description: "A synthetic company for the employer opening journey.",
      id: companyId,
      industry: "Information technology",
      name: companyName,
      slug: `${slugify(companyName)}-${companyId.slice(0, 4)}`,
      status: "approved",
      website: "https://synthetic-review.test",
    },
  });
  await db.companyMembership.create({
    data: {
      companyId,
      decidedAt: addDays(now, -10),
      decidedById: base.adminId,
      id: membershipId,
      requestedAt: addDays(now, -11),
      status: "active",
      userId: employerId,
    },
  });

  await approveCheck({
    adminId: base.adminId,
    auditorId: auditor.id,
    companyId,
    companyName,
    kind: "company_registration",
    submittedById: employerId,
  });
  await approveCheck({
    adminId: base.adminId,
    auditorId: auditor.id,
    companyId,
    companyName,
    kind: "representative_authority",
    membershipId,
    submittedById: employerId,
  });

  const draftPostingId = newId();
  const lockedPostingId = newId();
  const postedOpening = {
    companyId,
    description:
      "Support the internal team with device setup, tickets, and user guides.",
    location: "Quezon City",
    programId: base.programId,
    termId: base.termId,
    workMode: "onsite" as const,
  };

  await db.posting.createMany({
    data: [
      {
        ...postedOpening,
        applicationDeadline: addDays(now, 20),
        createdById: employerId,
        endsAt: addDays(now, 90),
        id: draftPostingId,
        slots: 2,
        startsAt: addDays(now, 30),
        slug: `synthetic-support-intern-${draftPostingId.slice(0, 4)}`,
        status: "draft",
        title: "Synthetic Support Intern",
      },
      {
        ...postedOpening,
        applicationDeadline: addDays(now, 18),
        createdById: employerId,
        endsAt: addDays(now, 88),
        id: lockedPostingId,
        publishedAt: addDays(now, -4),
        slots: 3,
        slug: `synthetic-data-intern-${lockedPostingId.slice(0, 4)}`,
        startsAt: addDays(now, 25),
        status: "published",
        title: "Synthetic Data Intern",
      },
    ],
  });

  const grade = await nextStudentNumber();
  const offerStudent = await createStudent({
    adminId: base.adminId,
    gradeNumber: grade,
    name: "Offer Student",
    programId: base.programId,
    runKey,
  });
  const rejectStudent = await createStudent({
    adminId: base.adminId,
    gradeNumber: grade + 1,
    name: "Reject Student",
    programId: base.programId,
    runKey,
  });
  const hostedStudent = await createStudent({
    adminId: base.adminId,
    gradeNumber: grade + 2,
    name: "Hosted Student",
    programId: base.programId,
    runKey,
  });

  const offerResume = resumeOf(offerStudent.profileId, employerId);
  const rejectResume = resumeOf(rejectStudent.profileId, employerId);
  const hostedResume = resumeOf(hostedStudent.profileId, employerId);
  await db.document.createMany({
    data: [offerResume, rejectResume, hostedResume],
  });

  const offerApplicationId = newId();
  const rejectApplicationId = newId();
  const hostedApplicationId = newId();
  await db.application.createMany({
    data: [
      {
        consentAt: addDays(now, -3),
        id: offerApplicationId,
        postingId: lockedPostingId,
        profileId: offerStudent.profileId,
        resumeDocumentId: offerResume.id,
        status: "under_review",
        submittedAt: addDays(now, -3),
      },
      {
        consentAt: addDays(now, -2),
        id: rejectApplicationId,
        postingId: lockedPostingId,
        profileId: rejectStudent.profileId,
        resumeDocumentId: rejectResume.id,
        status: "submitted",
        submittedAt: addDays(now, -2),
      },
      {
        consentAt: addDays(now, -40),
        decidedAt: addDays(now, -30),
        id: hostedApplicationId,
        postingId: lockedPostingId,
        profileId: hostedStudent.profileId,
        resumeDocumentId: hostedResume.id,
        status: "accepted",
        submittedAt: addDays(now, -40),
      },
    ],
  });

  // The hosted student holds one live placement at this company only.
  await db.placement.create({
    data: {
      adviserId: base.adviserId,
      applicationId: hostedApplicationId,
      companyId,
      companyName,
      courseHours: 300,
      endsAt: addDays(now, 40),
      id: newId(),
      profileId: hostedStudent.profileId,
      programId: base.programId,
      sectionCourseCode: base.sectionCourse.section.code,
      sectionCourseId: base.sectionCourse.id,
      startsAt: addDays(now, -20),
      status: "active",
      studentName: hostedStudent.name,
      supervisorName: "Sample Supervisor",
      termId: base.termId,
    },
  });

  // The published opening holds one filled slot for the accepted student.
  await db.posting.update({
    data: { filledSlots: 1 },
    where: { id: lockedPostingId },
  });

  return {
    companyName,
    draftPostingId,
    email: employerEmail,
    hostedStudentName: hostedStudent.name,
    lockedPostingId,
    offerApplicationId,
    offerStudentName: offerStudent.name,
    rejectApplicationId,
    rejectStudentName: rejectStudent.name,
  };
};

/** Move one draft deadline into the past, so a publish has to fail. */
export const expirePostingDeadline = async (
  postingId: string
): Promise<void> => {
  await db.posting.update({
    data: { applicationDeadline: addDays(new Date(), -1) },
    where: { id: postingId },
  });
};

export const restorePostingDeadline = async (
  postingId: string
): Promise<void> => {
  await db.posting.update({
    data: { applicationDeadline: addDays(new Date(), 20) },
    where: { id: postingId },
  });
};

export const closeEmployerDatabase = async (): Promise<void> => {
  await db.$disconnect();
};
