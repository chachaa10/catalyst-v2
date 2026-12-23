import { randomBytes, scrypt } from "node:crypto";
import type { ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

import { createPrismaClient, deriveDisplayName } from "@catalyst-v2/db";

import { guardE2eDatabase } from "./env";

export const STUDENT_NOTICE_EMAIL = "notifications.e2e.student@catalyst.seed";
export const STUDENT_NOTICE_PASSWORD = "StudentNotice1234!";
export const STUDENT_NOTICE_TITLE = "E2E application notice";

const scryptAsync = promisify<string, string, number, ScryptOptions, Buffer>(
  scrypt
);

const hashPassword = async (password: string) => {
  const salt = randomBytes(16).toString("hex");

  const derived = await scryptAsync(password.normalize("NFKC"), salt, 64, {
    N: 16_384,
    maxmem: 128 * 16_384 * 16 * 2,
    p: 1,
    r: 16,
  });

  return `${salt}:${derived.toString("hex")}`;
};

export const seedStudentNotificationsFixture = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const institution = await db.institution.findUniqueOrThrow({
      where: { slug: "main" },
    });

    const name = deriveDisplayName({
      givenName: "Notice",
      surname: "Student",
    });

    const userFields = {
      archivedAt: null,
      birthday: new Date("2003-04-05"),
      gender: "Female",
      phoneNumber: "09171234567",
      banned: false,
      email: STUDENT_NOTICE_EMAIL,
      emailVerified: true,
      givenName: "Notice",
      institutionId: institution.id,
      mustChangePassword: false,
      name,
      role: "student" as const,
      status: "active" as const,
      surname: "Student",
    };

    const student = await db.user.upsert({
      where: { slug: "notifications-e2e-student" },
      create: { slug: "notifications-e2e-student", ...userFields },
      update: userFields,
    });

    const passwordHash = await hashPassword(STUDENT_NOTICE_PASSWORD);

    await db.account.upsert({
      where: {
        providerId_accountId: {
          accountId: String(student.id),
          providerId: "credential",
        },
      },
      create: {
        accountId: String(student.id),
        password: passwordHash,
        providerId: "credential",
        userId: student.id,
      },
      update: { password: passwordHash },
    });

    await db.studentProfile.upsert({
      where: { userId: student.id },
      create: { studentId: "10700001", userId: student.id },
      update: { studentId: "10700001" },
    });

    const terms = await db.policyDocument.findFirstOrThrow({
      where: { isCurrent: true, policyType: "terms_and_conditions" },
    });

    const privacy = await db.policyDocument.findFirstOrThrow({
      where: { isCurrent: true, policyType: "data_privacy_notice" },
    });

    await db.policyAcceptance.upsert({
      where: {
        userId_termsPolicyId_privacyPolicyId: {
          privacyPolicyId: privacy.id,
          termsPolicyId: terms.id,
          userId: student.id,
        },
      },
      create: {
        privacyPolicyId: privacy.id,
        termsPolicyId: terms.id,
        userId: student.id,
      },
      update: {},
    });

    await db.user.update({
      data: { termsPolicyId: terms.id },
      where: { id: student.id },
    });

    const noticeFields = {
      body: "Open this notice to review the seeded application update.",
      isRead: false,
      notificationType: "application" as const,
      readAt: null,
      recipientId: student.id,
      subjectId: null,
      subjectSlug: null,
      subjectType: null,
      title: STUDENT_NOTICE_TITLE,
    };

    await db.notification.upsert({
      where: { slug: "notifications-e2e-application-notice" },
      create: { slug: "notifications-e2e-application-notice", ...noticeFields },
      update: noticeFields,
    });
  } finally {
    await db.$disconnect();
  }
};
