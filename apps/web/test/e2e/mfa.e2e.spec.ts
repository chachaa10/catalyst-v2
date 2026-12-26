import { createPrismaClient, deriveDisplayName } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";

import { generateE2eTotp, emailOtpForChallenge } from "./admin.fixture";
import { AUTH_ROLE_USERS, seedAuthRolesFixture } from "./auth-roles.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

const FRESH_ADMIN = {
  email: "mfa.enroll.admin@catalyst.seed",
  givenName: "Mfa",
  password: "MfaAdmin12345!",
  slug: "e2e-mfa-enroll-admin",
  surname: "Admin",
} as const;

const databaseUrl = () => guardE2eDatabase(e2eDatabaseUrl());

const decodeBase32 = (input: string) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;

  for (const character of input.replace(/[=]+$/u, "").toUpperCase()) {
    const value = alphabet.indexOf(character);

    if (value === -1) {
      continue;
    }

    buffer = buffer * 32 + value;
    bits += 5;

    if (bits >= 8) {
      bits -= 8;
      bytes.push(Math.floor(buffer / 2 ** bits) % 256);
      buffer %= 2 ** bits;
    }
  }

  return new TextDecoder().decode(new Uint8Array(bytes));
};

const wrongSixDigitCode = (code: string) =>
  code === "000000" ? "111111" : "000000";

const seedFreshAdmin = async () => {
  const db = createPrismaClient({ DATABASE_URL: databaseUrl() });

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
      givenName: FRESH_ADMIN.givenName,
      surname: FRESH_ADMIN.surname,
    });

    const fields = {
      archivedAt: null,
      banned: false,
      email: FRESH_ADMIN.email,
      emailVerified: true,
      givenName: FRESH_ADMIN.givenName,
      institutionId: institution.id,
      mustChangePassword: false,
      name,
      role: "admin" as const,
      status: "active" as const,
      surname: FRESH_ADMIN.surname,
      termsPolicyId: termsPolicy.id,
      twoFactorEnabled: false,
    };

    await db.user.updateMany({
      data: {
        banReason: "e2e mfa fixture handover",
        banned: true,
        status: "deactivated",
      },
      where: {
        NOT: { slug: FRESH_ADMIN.slug },
        role: "admin",
        status: "active",
      },
    });

    const user = await db.user.upsert({
      create: { slug: FRESH_ADMIN.slug, ...fields },
      update: fields,
      where: { slug: FRESH_ADMIN.slug },
    });

    await db.twoFactor.deleteMany({ where: { userId: user.id } });
    await db.session.deleteMany({ where: { userId: user.id } });

    const passwordHash = await hashPassword(FRESH_ADMIN.password);

    await db.account.upsert({
      create: {
        accountId: String(user.id),
        password: passwordHash,
        providerId: "credential",
        userId: user.id,
      },
      update: { password: passwordHash },
      where: {
        providerId_accountId: {
          accountId: String(user.id),
          providerId: "credential",
        },
      },
    });
    await db.policyAcceptance.upsert({
      create: {
        privacyPolicyId: privacyPolicy.id,
        termsPolicyId: termsPolicy.id,
        userId: user.id,
      },
      update: {},
      where: {
        userId_termsPolicyId_privacyPolicyId: {
          privacyPolicyId: privacyPolicy.id,
          termsPolicyId: termsPolicy.id,
          userId: user.id,
        },
      },
    });

    return user;
  } finally {
    await db.$disconnect();
  }
};

const signInWithPassword = async (
  page: Page,
  input: { email: string; password: string }
) => {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email", { exact: true }).fill(input.email);
  await page.getByLabel("Password", { exact: true }).fill(input.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
};

const mfaSuite = "mandatory multi-factor authentication @admin-credential";

test.describe.serial(mfaSuite, () => {
  test.beforeAll(async () => {
    await seedAuthRolesFixture(databaseUrl());
    await seedFreshAdmin();
  });

  test.afterAll(async () => {
    const db = createPrismaClient({ DATABASE_URL: databaseUrl() });

    await db.user.updateMany({
      data: {
        banReason: "restored after e2e mfa",
        banned: true,
        status: "deactivated",
      },
      where: { slug: FRESH_ADMIN.slug },
    });
    await db.user.updateMany({
      data: { banned: false, status: "active" },
      where: { slug: "e2e-admin" },
    });
    await db.$disconnect();
  });

  test("non-Admin first sign-in requires an email code and exposes account security", async ({
    page,
  }) => {
    const student = AUTH_ROLE_USERS.find((entry) => entry.role === "student");

    if (student === undefined) {
      throw new Error("Missing student e2e fixture.");
    }

    await signInWithPassword(page, {
      email: student.email,
      password: student.password,
    });
    await page.waitForURL(/\/login\/mfa\?method=otp$/u);
    await expect(
      page.getByRole("heading", { name: "Email verification", exact: true })
    ).toBeVisible();

    const code = await emailOtpForChallenge(page.request);

    await page
      .getByLabel("Verification code", { exact: true })
      .fill(wrongSixDigitCode(code));
    await page
      .getByRole("button", { name: "Verify email code", exact: true })
      .click();
    await expect(
      page.getByText("Enter the current verification code.", { exact: true })
    ).toBeVisible();

    await page.getByLabel("Verification code", { exact: true }).fill(code);
    await page
      .getByRole("button", { name: "Verify email code", exact: true })
      .click();
    await page.waitForURL("**/student");
    await page.waitForLoadState("networkidle");

    await page.goto("/student/security", { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("heading", { name: "Account security", exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Email verification is required", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Two-factor sign-in is not available in this release", {
        exact: true,
      })
    ).toHaveCount(0);
    await expect(
      page.getByText("Active sessions", { exact: true }).first()
    ).toBeVisible();
    await expect(page.getByText("This session", { exact: true })).toBeVisible();
  });

  test("fresh Admin enrolls TOTP, signs in with a recovery code and reauthenticates for recovery controls", async ({
    page,
  }) => {
    await signInWithPassword(page, {
      email: FRESH_ADMIN.email,
      password: FRESH_ADMIN.password,
    });
    await expect(
      page.getByText("Manual setup key", { exact: true })
    ).toBeVisible();

    const manualKeyText = await page.locator("code").first().textContent();
    const manualKey = (manualKeyText ?? "").trim();
    const backupCodes = await page.locator("ul.grid li").allInnerTexts();

    expect(manualKey.length).toBeGreaterThan(10);
    expect(backupCodes).toHaveLength(10);

    const secret = decodeBase32(manualKey);

    await page
      .getByLabel("Authenticator code", { exact: true })
      .fill(generateE2eTotp(secret));
    await page
      .getByRole("button", { name: "Verify and finish setup", exact: true })
      .click();
    await page.waitForURL("**/admin");
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("heading", { name: "Overview", exact: true })
    ).toBeVisible();

    await page.goto("/admin/settings/security", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("heading", { name: "Authenticator app", exact: true })
    ).toBeVisible();
    await expect(page.getByText("Configured", { exact: true })).toBeVisible();
    await expect(page.getByText("10 of 10", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Active sessions", exact: true })
    ).toBeVisible();
    await expect(page.getByText("This session", { exact: true })).toBeVisible();

    await page.evaluate(async () => {
      await fetch("/logout", {
        body: "",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        method: "POST",
      });
    });

    await signInWithPassword(page, {
      email: FRESH_ADMIN.email,
      password: FRESH_ADMIN.password,
    });
    await page.waitForURL(/\/login\/mfa\?method=totp$/u);
    await page
      .getByRole("link", { name: "Use a recovery code", exact: true })
      .click();
    await page.waitForURL(/\/login\/mfa\?method=recovery$/u);
    await page
      .getByLabel("Recovery code", { exact: true })
      .fill(backupCodes[0] ?? "");
    await page
      .getByRole("button", { name: "Verify recovery code", exact: true })
      .click();
    await page.waitForURL("**/admin");
    await page.waitForLoadState("networkidle");

    await page.goto("/admin/settings/security", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("9 of 10", { exact: true })).toBeVisible();

    await page
      .getByLabel("Account password", { exact: true })
      .fill(FRESH_ADMIN.password);
    await page
      .getByLabel("Authenticator code", { exact: true })
      .fill(generateE2eTotp(secret));
    await page
      .getByRole("button", { name: "View recovery codes", exact: true })
      .click();
    await expect(
      page.getByText("Current recovery codes", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(backupCodes[1] ?? "", { exact: true })
    ).toBeVisible();

    await page
      .getByLabel("Account email", { exact: true })
      .fill("mikaela.ramos@catalyst.seed");
    await page
      .getByLabel("Your current Admin password", { exact: true })
      .fill(FRESH_ADMIN.password);
    await page
      .getByLabel("Your authenticator code", { exact: true })
      .fill(wrongSixDigitCode(generateE2eTotp(secret)));
    await page
      .getByRole("button", { name: "Send recovery email", exact: true })
      .click();
    await expect(
      page
        .getByText("Enter the current code from your authenticator app.", {
          exact: true,
        })
        .first()
    ).toBeVisible();
  });
});
