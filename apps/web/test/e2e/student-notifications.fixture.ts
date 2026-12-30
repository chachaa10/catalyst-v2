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
    const institution = await db.orm.public.Institution.where({
      slug: "main",
    }).firstOrThrow();

    const name = deriveDisplayName({
      givenName: "Notice",
      surname: "Student",
    });

    const userFields = {
      archivedAt: null,
      birthday: "2003-04-05",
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

    const student = await db.orm.public.User.upsert({
      create: { slug: "notifications-e2e-student", ...userFields },
      update: userFields,
      conflictOn: ["slug"],
    });

    const passwordHash = await hashPassword(STUDENT_NOTICE_PASSWORD);

    await db.orm.public.Account.upsert({
      create: {
        accountId: String(student.id),
        password: passwordHash,
        providerId: "credential",
        userId: student.id,
      },
      update: { password: passwordHash },
      conflictOn: ["providerId", "accountId"],
    });

    await db.orm.public.StudentProfile.upsert({
      create: { studentId: "10700001", userId: student.id },
      update: { studentId: "10700001" },
      conflictOn: ["userId"],
    });

    const terms = await db.orm.public.PolicyDocument.where({
      isCurrent: true,
      policyType: "terms_and_conditions",
    }).firstOrThrow();

    const privacy = await db.orm.public.PolicyDocument.where({
      isCurrent: true,
      policyType: "data_privacy_notice",
    }).firstOrThrow();

    await db.orm.public.PolicyAcceptance.upsert({
      create: {
        privacyPolicyId: privacy.id,
        termsPolicyId: terms.id,
        userId: student.id,
      },
      update: {},
      conflictOn: ["userId", "termsPolicyId", "privacyPolicyId"],
    });

    await db.orm.public.User.where({ id: student.id }).updateFirst({
      termsPolicyId: terms.id,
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

    await db.orm.public.Notification.upsert({
      create: { slug: "notifications-e2e-application-notice", ...noticeFields },
      update: noticeFields,
      conflictOn: ["slug"],
    });
  } finally {
    await db.close();
  }
};
