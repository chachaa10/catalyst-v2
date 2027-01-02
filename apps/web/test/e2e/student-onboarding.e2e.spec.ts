import { randomUUID } from "node:crypto";

import { createPrismaClient, deriveDisplayName } from "@catalyst-v2/db";

import type { AuthRoleUser } from "./auth-roles.fixture";
import { seedAuthRolesFixture } from "./auth-roles.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expect, test } from "./rate-limit.fixture";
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

  const stale = await db.orm.public.User.where({ slug: STALE_SLUG })
    .select("id")
    .first();

  if (stale !== null) {
    await db.orm.public.AuditLog.where({ actorId: stale.id }).deleteAll();
    await db.orm.public.PolicyAcceptance.where({
      userId: stale.id,
    }).deleteAll();
    await db.orm.public.Session.where({ userId: stale.id }).deleteAll();
    await db.orm.public.StudentProfile.where({ userId: stale.id }).deleteAll();
    await db.orm.public.User.where({ id: stale.id }).deleteFirst();
  }

  await db.orm.public.PolicyDocument.where((x) =>
    x.slug.in([V2_TERMS_SLUG, V2_PRIVACY_SLUG])
  ).deleteAll();
  await db.orm.public.PolicyDocument.where((x) =>
    x.slug.in([V1_TERMS_SLUG, V1_PRIVACY_SLUG])
  ).updateAndCount({ archivedAt: null, isCurrent: true });
  await db.close();
});

test("student deep links require missing identity details after policy acceptance", async ({
  page,
}) => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  const runKey = randomUUID().slice(0, 8);

  const studentAccount: AuthRoleUser = {
    email: `onboarding.student.${runKey}@catalyst.seed`,
    givenName: "Onboarding",
    home: "/student",
    name: "Onboarding Student",
    password: "RoleStudent1234!",
    role: "student",
    slug: `e2e-onboarding-student-${runKey}`,
    surname: "Student",
  };

  const { users } = await seedAuthRolesFixture(url, [studentAccount]);
  const student = users.find((user) => user.slug === studentAccount.slug);

  if (student === undefined) {
    throw new Error("Missing student fixture");
  }

  const db = createPrismaClient({ DATABASE_URL: url });

  await db.orm.public.User.where({ id: student.id }).updateFirst({
    birthday: null,
    sex: null,
    phoneNumber: null,
  });

  const studentId = `6${String(
    Number.parseInt(runKey.slice(0, 7), 16) % 10_000_000
  ).padStart(7, "0")}`;

  await db.orm.public.StudentProfile.upsert({
    create: { studentId, userId: student.id },
    update: {},
    conflictOn: ["userId"],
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
  await page.getByRole("combobox", { name: "Sex", exact: true }).click();
  await page.getByRole("option", { name: "Female", exact: true }).click();
  await page
    .locator('form[action*="savePersonal"] button[type="submit"]')
    .click();
  await expect(
    page.getByText("Enter your phone number.").first()
  ).toBeVisible();
  await page.getByLabel("Phone number", { exact: true }).fill("9171234567");
  await page
    .locator('form[action*="savePersonal"] button[type="submit"]')
    .click();
  await expect(page).toHaveURL(/step=preferences/u);
  await page.goto("/student/onboarding?step=personal");
  await expect(page.getByLabel("Birthday", { exact: true })).toBeDisabled();
  await expect(
    page.getByRole("combobox", { name: "Sex", exact: true })
  ).toBeDisabled();

  const saved = await db.orm.public.User.where({ id: student.id })
    .select("birthday", "sex", "phoneNumber")
    .firstOrThrow();

  expect({
    birthday: saved.birthday,
    sex: saved.sex,
    phoneNumber: saved.phoneNumber,
  }).toStrictEqual({
    birthday: "2003-04-05",
    sex: "Female",
    phoneNumber: "+639171234567",
  });
  await db.close();
});

test("a newer current policy forces an active student to reaccept before private routes", async ({
  page,
}) => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  const db = createPrismaClient({ DATABASE_URL: url });

  const institution = await db.orm.public.Institution.where({
    slug: "main",
  }).firstOrThrow();

  const v1Terms = await db.orm.public.PolicyDocument.where({
    slug: V1_TERMS_SLUG,
  }).firstOrThrow();

  const v1Privacy = await db.orm.public.PolicyDocument.where({
    slug: V1_PRIVACY_SLUG,
  }).firstOrThrow();

  const effectiveAt = new Date("2026-06-02T00:00:00.000Z");

  const v2Terms = await db.orm.public.PolicyDocument.upsert({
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
    conflictOn: ["slug"],
  });

  const v2Privacy = await db.orm.public.PolicyDocument.upsert({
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
    conflictOn: ["slug"],
  });

  await db.orm.public.PolicyDocument.where((x) =>
    x.id.in([v1Terms.id, v1Privacy.id])
  ).updateAndCount({ isCurrent: false });

  const name = deriveDisplayName({
    givenName: "Stale",
    surname: "Policy",
  });

  const userFields = {
    archivedAt: null,
    banned: false,
    birthday: "2003-04-05",
    email: STALE_EMAIL,
    emailVerified: true,
    sex: "Female",
    givenName: "Stale",
    institutionId: institution.id,
    mustChangePassword: false,
    name,
    phoneNumber: "+639171234567",
    role: "student" as const,
    status: "active" as const,
    surname: "Policy",
    termsPolicyId: v1Terms.id,
  };

  const user = await db.orm.public.User.upsert({
    create: { slug: STALE_SLUG, ...userFields },
    update: userFields,
    conflictOn: ["slug"],
  });

  await db.orm.public.StudentProfile.upsert({
    create: { studentId: "20261232", userId: user.id },
    update: { studentId: "20261232" },
    conflictOn: ["userId"],
  });
  await db.orm.public.PolicyAcceptance.where({ userId: user.id }).deleteAll();
  await db.orm.public.PolicyAcceptance.create({
    privacyPolicyId: v1Privacy.id,
    termsPolicyId: v1Terms.id,
    userId: user.id,
  });

  const cookie = await createSignedSessionCookie(db, user.id);

  await page.context().addCookies([{ ...cookie, url: baseURL }]);

  const blocked = await page.request.get("/student/profile", {
    maxRedirects: 0,
  });

  expect(blocked.status()).toBe(200);
  expect(blocked.headers()["location"]).toBeUndefined();

  await page.goto("/student");
  await expect(page).toHaveURL(/\/student$/u);
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("alertdialog", {
      name: /Review and accept policies/u,
    })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Terms and Conditions", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Data Privacy Notice", exact: true })
  ).toBeVisible();
  await page
    .getByRole("checkbox", {
      name: /I agree to the Terms and Conditions/u,
    })
    .click();
  await page
    .getByRole("button", { name: "Accept and continue", exact: true })
    .click();
  await expect(
    page.getByRole("alertdialog", {
      name: /Review and accept policies/u,
    })
  ).toHaveCount(0);

  const updated = await db.orm.public.User.where({ id: user.id })
    .select("termsPolicyId")
    .firstOrThrow();

  expect(updated.termsPolicyId).toBe(v2Terms.id);

  const acceptedCount = await db.orm.public.PolicyAcceptance.where({
    privacyPolicyId: v2Privacy.id,
    termsPolicyId: v2Terms.id,
    userId: user.id,
  })
    .aggregate((a) => ({ total: a.count() }))
    .then((r) => r.total);

  expect(acceptedCount).toBe(1);

  const allowed = await page.request.get("/student/profile", {
    maxRedirects: 0,
  });

  expect(allowed.status()).toBe(200);
  await db.close();
});
