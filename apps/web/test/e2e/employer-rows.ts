import { shortKey, slugify } from "@catalyst-v2/core/shared/keys";
import { createPrismaClient } from "@catalyst-v2/db";

import {
  DEFAULT_PASSWORD,
  hashPassword,
} from "../../../../packages/db/prisma/seed/password";
import { addDays, newId } from "../../../../packages/db/prisma/seed/utils";
import { fixtures } from "./e2e.fixture";
import { adminCredentials, e2eDatabaseUrl, guardE2eDatabase } from "./env";

const db = createPrismaClient({
  DATABASE_URL: guardE2eDatabase(e2eDatabaseUrl()),
});

const newRunKey = () => newId().slice(0, 8);

export interface EmployerOpeningRows {
  draftPostingId: string;
  email: string;

  lockedPostingId: string;

  offerApplicationId: string;
  offerStudentName: string;

  rejectApplicationId: string;
  rejectStudentName: string;

  hostedStudentName: string;
  companyName: string;
}

const firstSubordinateNumber = 95_000_000;

const seededProgramId = async () => {
  const row = await db.sectionCourse.findUniqueOrThrow({
    select: { practicumCourse: { select: { programId: true } } },
    where: { id: fixtures().sectionCourse.id },
  });

  return row.practicumCourse.programId;
};

const syntheticProgramId = async () => {
  const seeded = await db.program.findUniqueOrThrow({
    select: {
      institutionId: true,
      ojtStartYear: true,
      ojtTargetMinutes: true,
    },
    where: { id: await seededProgramId() },
  });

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

export interface CompanyReviewState {
  decidedAt: Date | null;
  decidedById: string | null;
  decisionItem: string | null;
  decisionReason: string | null;
  status: "in_review" | "returned" | "approved" | "rejected";
  submissionId: string;
}

export const openCompanyRegistrationReview = async () => {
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

  if (latest === undefined) {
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

export const restoreCompanyRegistrationReview = async (
  state: CompanyReviewState
) => {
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

export const programOfPosting = async (postingId: string) => {
  const posting = await db.posting.findUniqueOrThrow({
    select: { programId: true },
    where: { id: postingId },
  });

  return posting.programId;
};

export const programOfStudent = async (profileId: string) => {
  const profile = await db.studentProfile.findUniqueOrThrow({
    select: { programId: true },
    where: { id: profileId },
  });

  return profile.programId;
};

export const touchSeededProgram = async () => {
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

const nextStudentNumber = async () => {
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

const createStudent = async (input: {
  adminId: string;
  gradeNumber: number;
  name: string;
  programId: string;
  runKey: string;
}) => {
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

const approveCheck = async (input: {
  adminId: string;
  auditorId: string;
  companyId: string;
  kind: "company_registration" | "representative_authority";
  membershipId?: string;
  submittedById: string;
  companyName: string;
}) => {
  const now = new Date();
  const requestId = newId();

  const requestData = {
    assignedAt: addDays(now, -8),
    auditorId: input.auditorId,
    closedAt: addDays(now, -3),
    code: shortKey("rr"),
    companyId: input.companyId,
    createdAt: addDays(now, -9),
    id: requestId,
    kind: input.kind,
  };

  if (input.membershipId !== undefined && input.membershipId !== "") {
    Object.assign(requestData, { membershipId: input.membershipId });
  }

  await db.recruitmentReviewRequest.create({ data: requestData });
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

export const createEmployerOpening = async () => {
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

export const expirePostingDeadline = async (postingId: string) => {
  await db.posting.update({
    data: { applicationDeadline: addDays(new Date(), -1) },
    where: { id: postingId },
  });
};

export const restorePostingDeadline = async (postingId: string) => {
  await db.posting.update({
    data: { applicationDeadline: addDays(new Date(), 20) },
    where: { id: postingId },
  });
};

export const closeEmployerDatabase = async () => {
  await db.$disconnect();
};
