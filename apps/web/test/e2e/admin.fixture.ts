import { createHmac, randomBytes, scrypt } from "node:crypto";
import type { ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

import { createPrismaClient, deriveDisplayName } from "@catalyst-v2/db";
import type { APIRequestContext, Page } from "@playwright/test";
import { symmetricEncrypt } from "better-auth/crypto";

import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

export const E2E_ADMIN_EMAIL = "e2e.admin@catalyst.seed";
export const E2E_ADMIN_PASSWORD = "E2eAdmin1234!";
export const E2E_ADVISER_EMAIL = "e2e.adviser@catalyst.seed";
export const E2E_ADVISER_PASSWORD = "E2eAdviser1234!";
export const E2E_PROGRAM_NAME = "Bachelor of Science in Civil Engineering";
export const E2E_PROGRAM_CODE = "BSCE";
export const E2E_TERM_NAME = "E2E Term 2026-2027 First";
export const E2E_TERM_CODE = "e2e-term";
export const E2E_SECTION_CODE = "BSCE3A";
export const E2E_ADMIN_TOTP_SECRET = "e2e-admin-totp-secret-value-01";

const recoveryCodes = () => {
  const codes: string[] = [];

  for (let index = 1; index <= 10; index += 1) {
    codes.push(`E2E${String(index).padStart(2, "0")}-A1B2C3`);
  }

  return codes;
};

export const E2E_ADMIN_RECOVERY_CODES = recoveryCodes();

export const generateE2eTotp = (secret: string, now = Date.now()) => {
  const counter = Math.floor(now / 30_000);
  const payload = Buffer.alloc(8);
  payload.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", secret).update(payload).digest();
  const offset = (digest.at(-1) ?? 0) % 16;

  const value =
    ((digest[offset] ?? 0) % 128) * 16_777_216 +
    ((digest[offset + 1] ?? 0) % 256) * 65_536 +
    ((digest[offset + 2] ?? 0) % 256) * 256 +
    ((digest[offset + 3] ?? 0) % 256);

  return String(value % 1_000_000).padStart(6, "0");
};

export const emailOtpForChallenge = async (request: APIRequestContext) => {
  const { cookies } = await request.storageState();
  const cookie = cookies.find(({ name }) => name.endsWith(".two_factor"));
  const [challenge] = decodeURIComponent(cookie?.value ?? "").split(".");

  if (challenge === undefined || !challenge.startsWith("2fa-")) {
    throw new Error("No active e2e email verification challenge was found.");
  }

  const db = createPrismaClient({
    DATABASE_URL: guardE2eDatabase(e2eDatabaseUrl()),
  });

  try {
    const row = await db.orm.public.Verification.where((x) =>
      x.expiresAt.gt(new Date())
    )
      .where({ identifier: `2fa-otp-${challenge}` })
      .select("value")
      .first();

    const code = row?.value.split(":")[0] ?? "";

    if (!/^\d{6}$/u.test(code)) {
      throw new Error("No active e2e email verification code was found.");
    }

    return code;
  } finally {
    await db.close();
  }
};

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

const policyEffectiveAt = new Date("2026-06-01T00:00:00.000Z");

export const seedE2eAdminFixture = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const institution = await db.orm.public.Institution.upsert({
      create: {
        slug: "main",
        name: "La Concepcion College",
        archivedAt: null,
      },
      update: { archivedAt: null, name: "La Concepcion College" },
      conflictOn: ["slug"],
    });

    const adminName = deriveDisplayName({
      givenName: "E2E",
      surname: "Admin",
    });

    const admin = await db.orm.public.User.upsert({
      create: {
        slug: "e2e-admin",
        email: E2E_ADMIN_EMAIL,
        emailVerified: true,
        name: adminName,
        givenName: "E2E",
        surname: "Admin",
        role: "admin",
        status: "active",
        mustChangePassword: true,
        twoFactorEnabled: true,
        institutionId: institution.id,
        archivedAt: null,
      },
      update: {
        email: E2E_ADMIN_EMAIL,
        emailVerified: true,
        name: adminName,
        givenName: "E2E",
        surname: "Admin",
        role: "admin",
        status: "active",
        mustChangePassword: true,
        twoFactorEnabled: true,
        institutionId: institution.id,
        archivedAt: null,
        banned: false,
      },
      conflictOn: ["slug"],
    });

    const adviserName = deriveDisplayName({
      givenName: "E2E",
      surname: "Adviser",
    });

    const adviser = await db.orm.public.User.upsert({
      create: {
        slug: "e2e-adviser",
        email: E2E_ADVISER_EMAIL,
        emailVerified: true,
        name: adviserName,
        givenName: "E2E",
        surname: "Adviser",
        role: "adviser",
        status: "active",
        mustChangePassword: true,
        institutionId: institution.id,
        archivedAt: null,
      },
      update: {
        email: E2E_ADVISER_EMAIL,
        emailVerified: true,
        name: adviserName,
        givenName: "E2E",
        surname: "Adviser",
        role: "adviser",
        status: "active",
        mustChangePassword: true,
        institutionId: institution.id,
        archivedAt: null,
        banned: false,
      },
      conflictOn: ["slug"],
    });

    const credentialFor = async (userId: bigint, password: string) => {
      const passwordHash = await hashPassword(password);

      return await db.orm.public.Account.upsert({
        create: {
          accountId: String(userId),
          password: passwordHash,
          providerId: "credential",
          userId,
        },
        update: { password: passwordHash },
        conflictOn: ["providerId", "accountId"],
      });
    };

    await credentialFor(admin.id, E2E_ADMIN_PASSWORD);
    await credentialFor(adviser.id, E2E_ADVISER_PASSWORD);

    const authSecret = process.env["BETTER_AUTH_SECRET"] ?? "";

    if (authSecret === "") {
      throw new Error("Missing BETTER_AUTH_SECRET for e2e TOTP seed.");
    }

    const twoFactorFields = {
      backupCodes: await symmetricEncrypt({
        data: JSON.stringify(E2E_ADMIN_RECOVERY_CODES),
        key: authSecret,
      }),
      failedVerificationCount: 0,
      lockedUntil: null,
      secret: await symmetricEncrypt({
        data: E2E_ADMIN_TOTP_SECRET,
        key: authSecret,
      }),
      verified: true,
    };

    const existingTwoFactor = await db.orm.public.TwoFactor.where({
      userId: admin.id,
    }).first();

    await (existingTwoFactor === null
      ? db.orm.public.TwoFactor.create({ ...twoFactorFields, userId: admin.id })
      : db.orm.public.TwoFactor.where({ id: existingTwoFactor.id }).updateFirst(
          twoFactorFields
        ));

    await db.orm.public.StaffProfile.upsert({
      create: {
        slug: "e2e-adviser-staff",
        userId: adviser.id,
        employeeId: "E2E-EMP-001",
      },
      update: { employeeId: "E2E-EMP-001" },
      conflictOn: ["userId"],
    });

    const seedPolicy = async (policy: {
      slug: string;
      policyType: "terms_and_conditions" | "data_privacy_notice";
      version: string;
      title: string;
      inlineBody: string;
    }) => {
      await db.orm.public.PolicyDocument.where({
        policyType: policy.policyType,
      })
        .where((x) => x.slug.neq(policy.slug))
        .where({ isCurrent: true })
        .updateAndCount({ isCurrent: false });

      return await db.orm.public.PolicyDocument.upsert({
        create: {
          slug: policy.slug,
          policyType: policy.policyType,
          version: policy.version,
          title: policy.title,
          contentUrl: null,
          inlineBody: policy.inlineBody,
          effectiveAt: policyEffectiveAt,
          isCurrent: true,
          archivedAt: null,
          createdById: admin.id,
          updatedById: admin.id,
        },
        update: {
          title: policy.title,
          inlineBody: policy.inlineBody,
          effectiveAt: policyEffectiveAt,
          isCurrent: true,
          archivedAt: null,
          updatedById: admin.id,
        },
        conflictOn: ["slug"],
      });
    };

    const termsPolicy = await seedPolicy({
      slug: "e2e-terms-and-conditions-v1",
      policyType: "terms_and_conditions",
      version: "1.0",
      title: "E2E Terms and Conditions",
      inlineBody: "# E2E Terms and Conditions\n\nSeeded e2e terms v1.0.",
    });

    const privacyPolicy = await seedPolicy({
      slug: "e2e-data-privacy-notice-v1",
      policyType: "data_privacy_notice",
      version: "1.0",
      title: "E2E Data Privacy Notice",
      inlineBody:
        "# E2E Data Privacy Notice\n\nSeeded e2e privacy notice v1.0.",
    });

    const acceptPolicies = async (userId: bigint) =>
      await db.orm.public.PolicyAcceptance.upsert({
        create: {
          userId,
          termsPolicyId: termsPolicy.id,
          privacyPolicyId: privacyPolicy.id,
        },
        update: {},
        conflictOn: ["userId", "termsPolicyId", "privacyPolicyId"],
      });

    await acceptPolicies(admin.id);
    await acceptPolicies(adviser.id);

    await db.orm.public.User.where({ id: admin.id }).updateFirst({
      termsPolicyId: termsPolicy.id,
    });
    await db.orm.public.User.where({ id: adviser.id }).updateFirst({
      termsPolicyId: termsPolicy.id,
    });

    const program = await db.orm.public.Program.upsert({
      create: {
        slug: "bsce",
        abbreviation: E2E_PROGRAM_CODE,
        name: E2E_PROGRAM_NAME,
        major: null,
        totalYearLevels: 4,
        ojtStartYear: 3,
        requiredHoursDefault: 300,
        status: "active",
        institutionId: institution.id,
        archivedAt: null,
      },
      update: {
        abbreviation: E2E_PROGRAM_CODE,
        name: E2E_PROGRAM_NAME,
        major: null,
        totalYearLevels: 4,
        ojtStartYear: 3,
        requiredHoursDefault: 300,
        status: "active",
        institutionId: institution.id,
        archivedAt: null,
      },
      conflictOn: ["slug"],
    });

    const term = await db.orm.public.AcademicTerm.upsert({
      create: {
        slug: E2E_TERM_CODE,
        code: E2E_TERM_CODE,
        name: E2E_TERM_NAME,
        academicYear: "2026-2027",
        semester: "first",
        startDate: "2026-06-01",
        endDate: "2026-11-30",
        status: "active",
        institutionId: institution.id,
        archivedAt: null,
      },
      update: {
        code: E2E_TERM_CODE,
        name: E2E_TERM_NAME,
        academicYear: "2026-2027",
        semester: "first",
        startDate: "2026-06-01",
        endDate: "2026-11-30",
        status: "active",
        institutionId: institution.id,
        archivedAt: null,
      },
      conflictOn: ["slug"],
    });

    const section = await db.orm.public.Section.upsert({
      create: {
        slug: "e2e-section-bsce",
        generatedName: E2E_SECTION_CODE,
        programId: program.id,
        termId: term.id,
        yearLevel: 3,
        sectionIdentifier: "A",
        status: "active",
        archivedAt: null,
      },
      update: {
        generatedName: E2E_SECTION_CODE,
        programId: program.id,
        termId: term.id,
        yearLevel: 3,
        sectionIdentifier: "A",
        status: "active",
        archivedAt: null,
      },
      conflictOn: ["slug"],
    });

    await db.orm.public.AdviserAssignment.upsert({
      create: {
        slug: "e2e-adviser-assignment",
        adviserId: adviser.id,
        assignedById: admin.id,
        programId: program.id,
        sectionId: section.id,
        termId: term.id,
        yearLevel: 3,
        status: "active",
      },
      update: {
        adviserId: adviser.id,
        assignedById: admin.id,
        programId: program.id,
        sectionId: section.id,
        termId: term.id,
        yearLevel: 3,
        status: "active",
      },
      conflictOn: ["slug"],
    });

    return { admin, adviser, institution, program, term, section };
  } finally {
    await db.close();
  }
};

export const gotoSettled = async (page: Page, path: string, attempt = 0) => {
  try {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle");
  } catch (error) {
    if (attempt >= 2) {
      throw error;
    }

    await page.waitForTimeout(500);
    await gotoSettled(page, path, attempt + 1);
  }
};

export type E2eSignInRole =
  | "admin"
  | "adviser"
  | "auditor"
  | "company_representative"
  | "student";

export const signInWithMfa = async (
  page: Page,
  input: {
    email: string;
    home: string;
    password: string;
    role: E2eSignInRole;
  }
) => {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email", { exact: true }).fill(input.email);
  await page.getByLabel("Password", { exact: true }).fill(input.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  if (input.role === "admin") {
    await page.waitForURL(/\/login\/mfa\?method=totp$/u);
    await page
      .getByLabel("Authenticator code", { exact: true })
      .fill(generateE2eTotp(E2E_ADMIN_TOTP_SECRET));
    await page
      .getByRole("button", { name: "Verify authenticator code", exact: true })
      .click();
  } else {
    await page.waitForURL(/\/login\/mfa\?method=otp$/u);
    await page
      .getByLabel("Verification code", { exact: true })
      .fill(await emailOtpForChallenge(page.request));
    await page
      .getByRole("button", { name: "Verify email code", exact: true })
      .click();
  }

  await page.waitForURL(`**${input.home}`);
  await page.waitForLoadState("networkidle");
};

export const signInWith = async (
  page: Page,
  credentials: { email: string; password: string }
) => {
  await signInWithMfa(page, {
    ...credentials,
    home: "/admin",
    role: "admin",
  });
};

export const signInAsAdmin = async (page: Page) => {
  await signInWith(page, {
    email: E2E_ADMIN_EMAIL,
    password: E2E_ADMIN_PASSWORD,
  });
};

export const signInAsAdviser = async (page: Page) => {
  await signInWithMfa(page, {
    email: E2E_ADVISER_EMAIL,
    home: "/adviser",
    password: E2E_ADVISER_PASSWORD,
    role: "adviser",
  });
};
