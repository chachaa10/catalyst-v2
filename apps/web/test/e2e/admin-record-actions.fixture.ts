import { createPrismaClient, deriveDisplayName } from "@catalyst-v2/db";
import { hashPassword } from "better-auth/crypto";

import { guardE2eDatabase } from "./env";

export const REC_ADVISER2_EMAIL = "rec.adviser2@catalyst.seed";

export const REC_ADVISER2_NAME = "Second Adviser";

export const REC_ADVISER2_OPTION_LABEL =
  "Second Adviser (rec.adviser2@catalyst.seed)";

export const ORIGINAL_ADVISER_OPTION_LABEL =
  "E2E Adviser (e2e.adviser@catalyst.seed)";

export const seedRecAdviser2Fixture = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const institution = await db.institution.findUniqueOrThrow({
      where: { slug: "main" },
    });

    const termsPolicy = await db.policyDocument.findUniqueOrThrow({
      where: { slug: "e2e-terms-and-conditions-v1" },
    });

    const privacyPolicy = await db.policyDocument.findUniqueOrThrow({
      where: { slug: "e2e-data-privacy-notice-v1" },
    });

    const name = deriveDisplayName({
      givenName: "Second",
      surname: "Adviser",
    });

    const fields = {
      archivedAt: null,
      banned: false,
      email: REC_ADVISER2_EMAIL,
      emailVerified: true,
      givenName: "Second",
      institutionId: institution.id,
      mustChangePassword: false,
      name,
      role: "adviser" as const,
      status: "active" as const,
      surname: "Adviser",
      termsPolicyId: termsPolicy.id,
    };

    const adviser = await db.user.upsert({
      where: { slug: "rec-adviser-2" },
      create: { slug: "rec-adviser-2", ...fields },
      update: fields,
    });

    const passwordHash = await hashPassword("RecAdviser1234!");

    await db.account.upsert({
      where: {
        providerId_accountId: {
          accountId: String(adviser.id),
          providerId: "credential",
        },
      },
      create: {
        accountId: String(adviser.id),
        password: passwordHash,
        providerId: "credential",
        userId: adviser.id,
      },
      update: { password: passwordHash },
    });

    await db.staffProfile.upsert({
      where: { userId: adviser.id },
      create: {
        slug: "rec-adviser-2-staff",
        userId: adviser.id,
        employeeId: "REC-EMP-002",
      },
      update: { employeeId: "REC-EMP-002" },
    });

    await db.policyAcceptance.upsert({
      where: {
        userId_termsPolicyId_privacyPolicyId: {
          privacyPolicyId: privacyPolicy.id,
          termsPolicyId: termsPolicy.id,
          userId: adviser.id,
        },
      },
      create: {
        privacyPolicyId: privacyPolicy.id,
        termsPolicyId: termsPolicy.id,
        userId: adviser.id,
      },
      update: {},
    });

    return adviser;
  } finally {
    await db.$disconnect();
  }
};
