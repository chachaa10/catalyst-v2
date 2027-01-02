import { createPrismaClient, deriveDisplayName } from "@catalyst-v2/db";
import type { Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import jsQR from "jsqr";

import { and, not } from "../orm-client";
import { generateE2eTotp, emailOtpForChallenge } from "./admin.fixture";
import { AUTH_ROLE_USERS, seedAuthRolesFixture } from "./auth-roles.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expect, test } from "./rate-limit.fixture";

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

const readSetupQrPayload = async (page: Page) => {
  const image = page.getByAltText(
    "QR code to add Catalyst OJT to your authenticator app"
  );

  await expect(image).toBeVisible();

  const pixels = await image.evaluate(async (element) => {
    if (!(element instanceof HTMLImageElement)) {
      throw new TypeError("Missing QR image element.");
    }

    await element.decode();

    const size = 256;
    const canvas = document.createElement("canvas");

    canvas.width = size;
    canvas.height = size;

    const context = canvas.getContext("2d");

    if (context === null) {
      throw new Error("Missing 2d canvas context.");
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, size, size);
    context.drawImage(element, 0, 0, size, size);

    const imageData = context.getImageData(0, 0, size, size);

    return {
      data: [...imageData.data],
      height: size,
      width: size,
    };
  });

  const decoded = jsQR(
    new Uint8ClampedArray(pixels.data),
    pixels.width,
    pixels.height
  );

  if (decoded === null) {
    throw new Error("The authenticator setup QR code could not be decoded.");
  }

  return decoded.data;
};

const seedFreshAdmin = async () => {
  const db = createPrismaClient({ DATABASE_URL: databaseUrl() });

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

    await db.orm.public.User.where((x) =>
      and(
        not(x.slug.eq(FRESH_ADMIN.slug)),
        x.role.eq("admin"),
        x.status.eq("active")
      )
    ).updateAndCount({
      banReason: "e2e mfa fixture handover",
      banned: true,
      status: "deactivated",
    });

    const user = await db.orm.public.User.upsert({
      create: { slug: FRESH_ADMIN.slug, ...fields },
      update: fields,
      conflictOn: ["slug"],
    });

    await db.orm.public.TwoFactor.where({ userId: user.id }).deleteAll();
    await db.orm.public.Session.where({ userId: user.id }).deleteAll();

    const passwordHash = await hashPassword(FRESH_ADMIN.password);

    await db.orm.public.Account.upsert({
      create: {
        accountId: String(user.id),
        password: passwordHash,
        providerId: "credential",
        userId: user.id,
      },
      update: { password: passwordHash },
      conflictOn: ["providerId", "accountId"],
    });
    await db.orm.public.PolicyAcceptance.upsert({
      create: {
        privacyPolicyId: privacyPolicy.id,
        termsPolicyId: termsPolicy.id,
        userId: user.id,
      },
      update: {},
      conflictOn: ["userId", "termsPolicyId", "privacyPolicyId"],
    });

    return user;
  } finally {
    await db.close();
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

    await db.orm.public.User.where({ slug: FRESH_ADMIN.slug }).updateAndCount({
      banReason: "restored after e2e mfa",
      banned: true,
      status: "deactivated",
    });
    await db.orm.public.User.where({ slug: "e2e-admin" }).updateAndCount({
      banned: false,
      status: "active",
    });
    await db.close();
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
    const otpAuthUri = await readSetupQrPayload(page);
    const parsedUri = new URL(otpAuthUri);
    const manualKey = parsedUri.searchParams.get("secret") ?? "";
    const backupCodes = await page.locator("ul.grid li").allInnerTexts();

    expect(parsedUri.protocol).toBe("otpauth:");
    expect(parsedUri.searchParams.get("issuer")).toBe("Catalyst OJT");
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
