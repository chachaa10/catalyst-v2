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
    const institution = await db.orm.public.Institution.where({
      slug: "main",
    }).firstOrThrow();

    const termsPolicy = await db.orm.public.PolicyDocument.where({
      slug: "e2e-terms-and-conditions-v1",
    }).firstOrThrow();

    const privacyPolicy = await db.orm.public.PolicyDocument.where({
      slug: "e2e-data-privacy-notice-v1",
    }).firstOrThrow();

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

    const adviser = await db.orm.public.User.upsert({
      create: { slug: "rec-adviser-2", ...fields },
      update: fields,
      conflictOn: ["slug"],
    });

    const passwordHash = await hashPassword("RecAdviser1234!");

    await db.orm.public.Account.upsert({
      create: {
        accountId: String(adviser.id),
        password: passwordHash,
        providerId: "credential",
        userId: adviser.id,
      },
      update: { password: passwordHash },
      conflictOn: ["providerId", "accountId"],
    });

    await db.orm.public.StaffProfile.upsert({
      create: {
        slug: "rec-adviser-2-staff",
        userId: adviser.id,
        employeeId: "REC-EMP-002",
      },
      update: { employeeId: "REC-EMP-002" },
      conflictOn: ["userId"],
    });

    await db.orm.public.PolicyAcceptance.upsert({
      create: {
        privacyPolicyId: privacyPolicy.id,
        termsPolicyId: termsPolicy.id,
        userId: adviser.id,
      },
      update: {},
      conflictOn: ["userId", "termsPolicyId", "privacyPolicyId"],
    });

    return adviser;
  } finally {
    await db.close();
  }
};
