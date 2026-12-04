import { createPrismaClient } from "@catalyst-v2/db";

import {
  DEFAULT_PASSWORD,
  hashPassword,
} from "../../../../packages/db/prisma/seed/password";
import { addDays, newId } from "../../../../packages/db/prisma/seed/utils";
import { adminCredentials, e2eDatabaseUrl, guardE2eDatabase } from "./env";

const db = createPrismaClient({
  DATABASE_URL: guardE2eDatabase(e2eDatabaseUrl()),
});

export const homeFolders = [
  "due",
  "with_adviser",
  "returned",
  "cleared",
  "complete",
] as const;

export type HomeFolder = (typeof homeFolders)[number];

export interface HomeStudent {
  email: string;
  name: string;
}

const returnReason = "The MOA carries no attorney seal.";
const firstHomeStudentNumber = 90_000_000;

const runKey = newId().slice(0, 8);

const isCleared = (folder: HomeFolder) =>
  folder === "cleared" || folder === "complete";

const isReturned = (folder: HomeFolder) => folder === "returned";

const isComplete = (folder: HomeFolder) => folder === "complete";

const awaitsAdviser = (folder: HomeFolder) =>
  folder === "with_adviser" || folder === "returned";

const rowsFor = (folder: HomeFolder) => {
  const name = `Sample Home ${folder.replaceAll("_", " ")}`;

  return {
    email: `e2e.home.${folder.replaceAll("_", "-")}.${runKey}@lcc.edu.ph`,
    name,
  };
};

const context = async () => {
  const adviser = await db.user.findUniqueOrThrow({
    select: { id: true },
    where: { email: "e2e.adviser@lcc.edu.ph" },
  });

  const admin = await db.user.findUniqueOrThrow({
    select: { id: true },
    where: { email: adminCredentials.email },
  });

  const program = await db.program.findFirstOrThrow({ select: { id: true } });
  const term = await db.term.findFirstOrThrow({ select: { id: true } });

  const sectionCourse = await db.sectionCourse.findFirstOrThrow({
    select: { id: true, section: { select: { code: true } } },
  });

  const company = await db.company.findFirstOrThrow({
    select: { id: true, name: true },
  });

  return {
    adminId: admin.id,
    adviserId: adviser.id,
    company,
    programId: program.id,
    sectionCourse,
    termId: term.id,
  };
};

export const nextHomeStudentNumber = async () => {
  const last = await db.studentProfile.findFirst({
    orderBy: { studentId: "desc" },
    select: { studentId: true },
    where: { studentId: { startsWith: "9" } },
  });

  return last ? Number(last.studentId) + 1 : firstHomeStudentNumber;
};

export const createHomeStudent = async (
  folder: HomeFolder,
  studentNumber: number
) => {
  const row = rowsFor(folder);
  const base = await context();
  const passwordHash = await hashPassword(DEFAULT_PASSWORD);
  const now = new Date();
  const userId = newId();
  const profileId = newId();

  await db.user.create({
    data: {
      email: row.email,
      emailVerified: true,
      id: userId,
      name: row.name,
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
      grantedBy: base.adminId,
      id: newId(),
      role: "STUDENT",
      scopeId: base.programId,
      scopeType: "PROGRAM",
      userId,
    },
  });
  await db.studentProfile.create({
    data: {
      email: row.email,
      firstName: "Sample",
      id: profileId,
      lastName: `Home ${folder.replaceAll("_", " ")}`,
      programId: base.programId,
      studentId: String(studentNumber),
      userId,
      yearLevel: 4,
    },
  });

  const enrollment = await db.courseEnrollment.create({
    data: {
      id: newId(),
      profileId,
      sectionCourseId: base.sectionCourse.id,
      status: "active",
      termId: base.termId,
    },
    select: { id: true },
  });

  const clearance = await db.placementClearance.create({
    data: {
      adviserId: base.adviserId,
      companyId: base.company.id,
      enrollmentId: enrollment.id,
      id: newId(),
      status: isCleared(folder) ? "cleared" : "pending",
    },
    select: { id: true },
  });

  if (awaitsAdviser(folder)) {
    await db.clearanceSubmission.create({
      data: {
        clearanceId: clearance.id,
        decidedAt: isReturned(folder) ? addDays(now, -1) : null,
        decidedById: isReturned(folder) ? base.adviserId : null,
        decision: isReturned(folder) ? "returned" : "in_review",
        id: newId(),
        returnReason: isReturned(folder) ? returnReason : null,
        revision: 1,
        submittedAt: addDays(now, -4),
        submittedById: userId,
      },
    });
  }

  if (isCleared(folder)) {
    await db.clearanceSubmission.create({
      data: {
        clearanceId: clearance.id,
        decidedAt: addDays(now, -10),
        decidedById: base.adviserId,
        decision: "cleared",
        id: newId(),
        revision: 1,
        submittedAt: addDays(now, -12),
        submittedById: userId,
      },
    });

    const placement = await db.placement.create({
      data: {
        adviserId: base.adviserId,
        clearanceId: clearance.id,
        companyId: base.company.id,
        companyName: base.company.name,
        endsAt: addDays(now, 30),
        id: newId(),
        profileId,
        programId: base.programId,
        sectionCourseCode: base.sectionCourse.section.code,
        sectionCourseId: base.sectionCourse.id,
        startsAt: addDays(now, -20),
        status: isComplete(folder) ? "completed" : "active",
        studentName: row.name,
        supervisorName: "Sample Supervisor",
        termId: base.termId,
      },
      select: { id: true },
    });

    if (isComplete(folder)) {
      const weekStart = addDays(now, -14);

      const report = await db.weeklyAccomplishmentReport.create({
        data: {
          id: newId(),
          placementId: placement.id,
          weekEnd: addDays(weekStart, 6),
          weekNumber: 1,
          weekStart,
        },
        select: { id: true },
      });

      const signed = await db.document.create({
        data: {
          declaredType: "application/pdf",
          detectedType: "application/pdf",
          fileName: "sample-signed-week.pdf",
          id: newId(),
          ownerId: placement.id,
          ownerType: "placement",
          scanResult: "No threats found.",
          scanStatus: "ready",
          sizeBytes: 120_000,
          storageKey: `files/2026/11/${newId()}`,
          type: "weekly_report",
          uploadedById: userId,
        },
        select: { id: true },
      });

      await db.warSubmission.create({
        data: {
          contentSha256: "d".repeat(64),
          decidedAt: addDays(now, -8),
          decidedById: base.adviserId,
          documentId: signed.id,
          id: newId(),
          placementId: placement.id,
          recordedMinutes: 600,
          reportId: report.id,
          revision: 1,
          status: "recorded",
          submittedAt: addDays(now, -9),
          submittedById: userId,
        },
      });

      const document = await db.document.create({
        data: {
          declaredType: "application/pdf",
          detectedType: "application/pdf",
          fileName: "sample-narrative.pdf",
          id: newId(),
          ownerId: placement.id,
          ownerType: "placement",
          scanResult: "No threats found.",
          scanStatus: "ready",
          sizeBytes: 200_000,
          storageKey: `files/2026/11/${newId()}`,
          type: "narrative_report",
          uploadedById: userId,
        },
        select: { id: true },
      });

      await db.narrativeSubmission.create({
        data: {
          decidedAt: addDays(now, -1),
          decidedById: base.adviserId,
          documentId: document.id,
          id: newId(),
          placementId: placement.id,
          recordedMinutes: 600,
          revision: 1,
          status: "accepted",
          targetMinutes: 600,
          submittedAt: addDays(now, -2),
          submittedById: userId,
        },
      });
    }
  }

  return { email: row.email, name: row.name };
};

export const returnedReason = returnReason;

export const closeHomeDatabase = async () => {
  await db.$disconnect();
};
