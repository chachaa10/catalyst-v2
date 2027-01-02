import { createHash, randomBytes } from "node:crypto";

import { createAuth } from "@catalyst-v2/auth";
import { createPrismaClient } from "@catalyst-v2/db";

import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expect, test } from "./rate-limit.fixture";

const ACTIVATION_EMAIL = "activation.e2e.student@catalyst.seed";
const ACTIVATION_PASSWORD = "ActivationStudent1234!";

test("an invalid invitation cannot activate an account", async ({ page }) => {
  await page.goto("/activate?token=expired");
  await expect(
    page.getByRole("heading", { name: "Activate your account" })
  ).toBeVisible();
  await page.locator("#password").fill("Example1234!");
  await page.locator("#confirmPassword").fill("Example1234!");
  await page.getByRole("button", { name: "Activate account" }).click();
  await expect(
    page.getByRole("heading", { name: "Invitation unavailable" })
  ).toBeVisible();
});

test("a pending student activates with a permanent password and signs in", async ({
  page,
}) => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  const db = createPrismaClient({ DATABASE_URL: url });

  const institution = await db.orm.public.Institution.where({
    slug: "main",
  }).firstOrThrow();

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");

  const existing = await db.orm.public.User.where({ email: ACTIVATION_EMAIL })
    .select("id")
    .first();

  if (existing !== null) {
    await db.orm.public.Account.where({ userId: existing.id }).deleteAll();
    await db.orm.public.Session.where({ userId: existing.id }).deleteAll();
    await db.orm.public.StudentProfile.where({
      userId: existing.id,
    }).deleteAll();
    await db.orm.public.PolicyAcceptance.where({
      userId: existing.id,
    }).deleteAll();
    await db.orm.public.User.where({ id: existing.id }).deleteFirst();
  }

  const user = await db.orm.public.User.create({
    email: ACTIVATION_EMAIL,
    emailVerified: false,
    givenName: "Activation",
    institutionId: institution.id,
    invitationTokenExpiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
    invitationTokenHash: tokenHash,
    mustChangePassword: true,
    name: "Activation Student",
    role: "student",
    slug: "activation-e2e-student",
    status: "pending_activation",
    surname: "Student",
  });

  await db.orm.public.StudentProfile.create({
    studentId: "20261231",
    userId: user.id,
  });

  const initialAccountCount = await db.orm.public.Account.where({
    userId: user.id,
  })
    .aggregate((a) => ({ total: a.count() }))
    .then((r) => r.total);

  expect(initialAccountCount).toBe(0);

  await page.goto(`/activate?token=${encodeURIComponent(token)}`);
  await expect(
    page.getByRole("heading", { name: "Activate your account" })
  ).toBeVisible();
  await expect(page.getByLabel("Temporary password")).toHaveCount(0);
  await page.locator("#password").fill(ACTIVATION_PASSWORD);
  await page.locator("#confirmPassword").fill(ACTIVATION_PASSWORD);
  await page.getByRole("button", { name: "Activate account" }).click();
  await expect(
    page.getByRole("heading", { name: "Account activated" })
  ).toBeVisible();

  const stored = await db.orm.public.User.where({ id: user.id })
    .select(
      "emailVerified",
      "invitationTokenExpiresAt",
      "invitationTokenHash",
      "mustChangePassword",
      "status"
    )
    .firstOrThrow();

  expect(stored).toStrictEqual({
    emailVerified: true,
    invitationTokenExpiresAt: null,
    invitationTokenHash: null,
    mustChangePassword: false,
    status: "active",
  });

  const accounts = await db.orm.public.Account.where({ userId: user.id })
    .select("password", "providerId")
    .all();

  expect(accounts).toHaveLength(1);
  expect(accounts[0]?.providerId).toBe("credential");
  expect(accounts[0]?.password).toBeTruthy();

  const secret = process.env["BETTER_AUTH_SECRET"] ?? "";

  if (secret === "") {
    throw new Error("Missing BETTER_AUTH_SECRET for activation sign-in.");
  }

  const auth = createAuth(
    { BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: baseURL },
    db
  );

  const signedIn = await auth.api.signInEmail({
    body: { email: ACTIVATION_EMAIL, password: ACTIVATION_PASSWORD },
    returnHeaders: true,
  });

  expect(signedIn.response.user.email).toBe(ACTIVATION_EMAIL);
  expect(signedIn.response.user.emailVerified).toBe(true);
  await db.close();
});
