import { createPrismaClient, deriveDisplayName } from "@catalyst-v2/db";
import { hashPassword } from "better-auth/crypto";

import { seedAuthRolesFixture } from "./auth-roles.fixture";
import { guardE2eDatabase } from "./env";

export const CONTINUITY_PASSWORD = "RoleAuditor1234!";

export interface ContinuityAuditor {
  credentials: {
    email: string;
    home: "/auditor";
    name: string;
    password: string;
    role: "auditor";
  };
  user: { id: bigint; slug: string };
}

const auditorFor = async (
  db: ReturnType<typeof createPrismaClient>,
  seeded: Awaited<ReturnType<typeof seedAuthRolesFixture>>,
  input: { email: string; givenName: string; slug: string; surname: string }
) => {
  const name = deriveDisplayName({
    givenName: input.givenName,
    surname: input.surname,
  });

  const fields = {
    archivedAt: null,
    banned: false,
    email: input.email,
    emailVerified: true,
    givenName: input.givenName,
    institutionId: seeded.institution.id,
    mustChangePassword: false,
    name,
    role: "auditor" as const,
    status: "active" as const,
    surname: input.surname,
  };

  const user = await db.user.upsert({
    where: { slug: input.slug },
    create: { slug: input.slug, ...fields },
    update: fields,
  });

  const passwordHash = await hashPassword(CONTINUITY_PASSWORD);

  await db.account.upsert({
    where: {
      providerId_accountId: {
        accountId: String(user.id),
        providerId: "credential",
      },
    },
    create: {
      accountId: String(user.id),
      password: passwordHash,
      providerId: "credential",
      userId: user.id,
    },
    update: { password: passwordHash },
  });
  await db.policyAcceptance.upsert({
    where: {
      userId_termsPolicyId_privacyPolicyId: {
        privacyPolicyId: seeded.privacyPolicy.id,
        termsPolicyId: seeded.termsPolicy.id,
        userId: user.id,
      },
    },
    create: {
      privacyPolicyId: seeded.privacyPolicy.id,
      termsPolicyId: seeded.termsPolicy.id,
      userId: user.id,
    },
    update: {},
  });
  await db.user.update({
    data: { termsPolicyId: seeded.termsPolicy.id },
    where: { id: user.id },
  });

  return {
    credentials: {
      email: input.email,
      home: "/auditor",
      name,
      password: CONTINUITY_PASSWORD,
      role: "auditor",
    },
    user: { id: user.id, slug: user.slug },
  } satisfies ContinuityAuditor;
};

export const seedAuditorContinuityFixture = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const seeded = await seedAuthRolesFixture(url);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const leaving = await auditorFor(db, seeded, {
      email: "continuity.leaving@catalyst.seed",
      givenName: "Leaving",
      slug: "e2e-continuity-leaving",
      surname: "Auditor",
    });

    const remaining = await auditorFor(db, seeded, {
      email: "continuity.remaining@catalyst.seed",
      givenName: "Remaining",
      slug: "e2e-continuity-remaining",
      surname: "Auditor",
    });

    const admin = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-admin" },
    });

    const student = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-role-student" },
    });

    return { admin, leaving, remaining, seeded, student };
  } finally {
    await db.$disconnect();
  }
};
