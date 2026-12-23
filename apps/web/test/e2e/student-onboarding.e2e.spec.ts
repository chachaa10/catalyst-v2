import { createPrismaClient, deriveDisplayName } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";

import { seedAuthRolesFixture } from "./auth-roles.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { createSignedSessionCookie } from "./session.fixture";

const STALE_SLUG = "stale-policy-e2e-student";
const STALE_EMAIL = "stale.policy.e2e@catalyst.seed";
const V1_TERMS_SLUG = "e2e-terms-and-conditions-v1";
const V1_PRIVACY_SLUG = "e2e-data-privacy-notice-v1";
const V2_TERMS_SLUG = "e2e-terms-and-conditions-v2";
const V2_PRIVACY_SLUG = "e2e-data-privacy-notice-v2";

test.afterAll(async () => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  const db = createPrismaClient({ DATABASE_URL: url });

  const stale = await db.user.findUnique({
    select: { id: true },
    where: { slug: STALE_SLUG },
  });

  if (stale !== null) {
    await db.policyAcceptance.deleteMany({ where: { userId: stale.id } });
    await db.session.deleteMany({ where: { userId: stale.id } });
    await db.studentProfile.deleteMany({ where: { userId: stale.id } });
    await db.user.delete({ where: { id: stale.id } });
  }

  await db.policyDocument.deleteMany({
    where: { slug: { in: [V2_TERMS_SLUG, V2_PRIVACY_SLUG] } },
  });
  await db.policyDocument.updateMany({
    data: { archivedAt: null, isCurrent: true },
    where: { slug: { in: [V1_TERMS_SLUG, V1_PRIVACY_SLUG] } },
  });
  await db.$disconnect();
});

test("student deep links require missing identity details after policy acceptance", async ({
  page,
}) => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  const { users } = await seedAuthRolesFixture(url);
  const student = users.find((user) => user.role === "student");

  if (student === undefined) {
    throw new Error("Missing student fixture");
  }

  const db = createPrismaClient({ DATABASE_URL: url });

  await db.user.update({
    where: { id: student.id },
    data: { birthday: null, gender: null, phoneNumber: null },
  });
  await db.studentProfile.upsert({
    where: { userId: student.id },
    create: { studentId: "20261223", userId: student.id },
    update: {},
  });

  const cookie = await createSignedSessionCookie(db, student.id);

  await page.context().addCookies([{ ...cookie, url: baseURL }]);

  const response = await page.request.get("/student/profile", {
    maxRedirects: 0,
  });

  expect(response.status()).toBe(303);
  expect(response.headers()["location"]).toBe("/student/onboarding");

  await page.goto("/student/profile");
  await expect(page).toHaveURL(/\/student\/onboarding/u);

  await page.goto("/student/onboarding?step=personal");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Birthday", { exact: true }).fill("2003-04-05");
  await page.getByLabel("Gender", { exact: true }).fill("Female");
  await page
    .locator('form[action*="savePersonal"] button[type="submit"]')
    .click();
  await expect(
    page.getByText("Enter your phone number.").first()
  ).toBeVisible();
  await page.getByLabel("Phone number", { exact: true }).fill("09171234567");
  await page
    .locator('form[action*="savePersonal"] button[type="submit"]')
    .click();
  await expect(page).toHaveURL(/step=preferences/u);
  await page.goto("/student/onboarding?step=personal");
  await expect(page.locator('input[name="birthday"]')).toHaveCount(0);
  await expect(page.locator('input[name="gender"]')).toHaveCount(0);

  const saved = await db.user.findUniqueOrThrow({
    select: { birthday: true, gender: true, phoneNumber: true },
    where: { id: student.id },
  });

  expect({
    birthday: saved.birthday?.toISOString().slice(0, 10),
    gender: saved.gender,
    phoneNumber: saved.phoneNumber,
  }).toStrictEqual({
    birthday: "2003-04-05",
    gender: "Female",
    phoneNumber: "09171234567",
  });
  await db.$disconnect();
});

test("a newer current policy forces an active student to reaccept before private routes", async ({
  page,
}) => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  const db = createPrismaClient({ DATABASE_URL: url });

  const institution = await db.institution.findUniqueOrThrow({
    where: { slug: "main" },
  });

  const v1Terms = await db.policyDocument.findUniqueOrThrow({
    where: { slug: V1_TERMS_SLUG },
  });

  const v1Privacy = await db.policyDocument.findUniqueOrThrow({
    where: { slug: V1_PRIVACY_SLUG },
  });

  const effectiveAt = new Date("2026-06-02T00:00:00.000Z");

  const v2Terms = await db.policyDocument.upsert({
    where: { slug: V2_TERMS_SLUG },
    create: {
      archivedAt: null,
      effectiveAt,
      inlineBody: "# E2E Terms and Conditions v2\n\nSeeded e2e terms v2.0.",
      isCurrent: true,
      policyType: "terms_and_conditions",
      slug: V2_TERMS_SLUG,
      title: "E2E Terms and Conditions v2",
      version: "2.0",
    },
    update: {
      archivedAt: null,
      effectiveAt,
      isCurrent: true,
      inlineBody: "# E2E Terms and Conditions v2\n\nSeeded e2e terms v2.0.",
      title: "E2E Terms and Conditions v2",
      version: "2.0",
    },
  });

  const v2Privacy = await db.policyDocument.upsert({
    where: { slug: V2_PRIVACY_SLUG },
    create: {
      archivedAt: null,
      effectiveAt,
      inlineBody:
        "# E2E Data Privacy Notice v2\n\nSeeded e2e privacy notice v2.0.",
      isCurrent: true,
      policyType: "data_privacy_notice",
      slug: V2_PRIVACY_SLUG,
      title: "E2E Data Privacy Notice v2",
      version: "2.0",
    },
    update: {
      archivedAt: null,
      effectiveAt,
      isCurrent: true,
      inlineBody:
        "# E2E Data Privacy Notice v2\n\nSeeded e2e privacy notice v2.0.",
      title: "E2E Data Privacy Notice v2",
      version: "2.0",
    },
  });

  await db.policyDocument.updateMany({
    data: { isCurrent: false },
    where: { id: { in: [v1Terms.id, v1Privacy.id] } },
  });

  const name = deriveDisplayName({
    givenName: "Stale",
    surname: "Policy",
  });

  const userFields = {
    archivedAt: null,
    banned: false,
    birthday: new Date("2003-04-05"),
    email: STALE_EMAIL,
    emailVerified: true,
    gender: "Female",
    givenName: "Stale",
    institutionId: institution.id,
    mustChangePassword: false,
    name,
    phoneNumber: "09171234567",
    role: "student" as const,
    status: "active" as const,
    surname: "Policy",
    termsPolicyId: v1Terms.id,
  };

  const user = await db.user.upsert({
    where: { slug: STALE_SLUG },
    create: { slug: STALE_SLUG, ...userFields },
    update: userFields,
  });

  await db.studentProfile.upsert({
    where: { userId: user.id },
    create: { studentId: "20261232", userId: user.id },
    update: { studentId: "20261232" },
  });
  await db.policyAcceptance.deleteMany({ where: { userId: user.id } });
  await db.policyAcceptance.create({
    data: {
      privacyPolicyId: v1Privacy.id,
      termsPolicyId: v1Terms.id,
      userId: user.id,
    },
  });

  const cookie = await createSignedSessionCookie(db, user.id);

  await page.context().addCookies([{ ...cookie, url: baseURL }]);

  const blocked = await page.request.get("/student/profile", {
    maxRedirects: 0,
  });

  expect(blocked.status()).toBe(303);
  expect(blocked.headers()["location"]).toBe("/terms-and-conditions");

  await page.goto("/student");
  await expect(page).toHaveURL(/\/terms-and-conditions/u);
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(/Version 2\.0/u).first()).toBeVisible();
  await page
    .getByRole("checkbox", {
      name: /I agree to the Terms and Conditions/u,
    })
    .click();
  await page
    .getByRole("button", { name: "Accept and continue", exact: true })
    .click();
  await page.waitForURL(/\/student$/u);

  const updated = await db.user.findUniqueOrThrow({
    select: { termsPolicyId: true },
    where: { id: user.id },
  });

  expect(updated.termsPolicyId).toBe(v2Terms.id);

  const acceptedCount = await db.policyAcceptance.count({
    where: {
      privacyPolicyId: v2Privacy.id,
      termsPolicyId: v2Terms.id,
      userId: user.id,
    },
  });

  expect(acceptedCount).toBe(1);

  const allowed = await page.request.get("/student/profile", {
    maxRedirects: 0,
  });

  expect(allowed.status()).toBe(200);
  await db.$disconnect();
});
