import { createPrismaClient } from "@catalyst-v2/db";
import { signJWT } from "better-auth/crypto";

import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expect, test } from "./rate-limit.fixture";
import { createSignedSessionCookie } from "./session.fixture";

const REP_EMAIL = "maria.santos@cebuharbor.test";
const REP_PASSWORD = "HarborPass1234!";

test("a company representative self-registers, verifies email and reaches the role home", async ({
  page,
}) => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  const db = createPrismaClient({ DATABASE_URL: url });

  const terms = await db.orm.public.PolicyDocument.where({
    slug: "e2e-terms-and-conditions-v1",
  }).firstOrThrow();

  const privacy = await db.orm.public.PolicyDocument.where({
    slug: "e2e-data-privacy-notice-v1",
  }).firstOrThrow();

  const existing = await db.orm.public.User.where({ email: REP_EMAIL })
    .select("id")
    .first();

  if (existing !== null) {
    await db.orm.public.Company.where({
      employerUserId: existing.id,
    }).deleteAll();
    await db.orm.public.PolicyAcceptance.where({
      userId: existing.id,
    }).deleteAll();
    await db.orm.public.Account.where({ userId: existing.id }).deleteAll();
    await db.orm.public.Session.where({ userId: existing.id }).deleteAll();
    await db.orm.public.User.where({ id: existing.id }).deleteFirst();
  }

  await page.goto("/sign-up/company-representative", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForLoadState("networkidle");
  await page
    .getByLabel("Company name", { exact: true })
    .fill("Cebu Harbor Logistics");
  await page.getByLabel("Industry", { exact: true }).fill("Logistics");
  await page
    .getByLabel("Office address", { exact: true })
    .fill("12 Mabini Street, Cebu City");
  await page.getByLabel("Contact person", { exact: true }).fill("Maria Santos");
  await page.getByLabel("Work email", { exact: true }).fill(REP_EMAIL);
  await page.locator("#password").fill(REP_PASSWORD);
  await page
    .getByRole("checkbox", {
      name: /I accept the Terms and Conditions/u,
    })
    .click();
  await page
    .getByRole("button", { name: "Create company account", exact: true })
    .click();
  await page.waitForURL(/\/login\?verify=1$/u);

  const user = await db.orm.public.User.where({ email: REP_EMAIL })
    .select(
      "emailVerified",
      "givenName",
      "id",
      "role",
      "status",
      "surname",
      "termsPolicyId"
    )
    .firstOrThrow();

  expect({
    emailVerified: user.emailVerified,
    givenName: user.givenName,
    role: user.role,
    status: user.status,
    surname: user.surname,
    termsPolicyId: user.termsPolicyId,
  }).toStrictEqual({
    emailVerified: false,
    givenName: "Maria",
    role: "company_representative",
    status: "active",
    surname: "Santos",
    termsPolicyId: terms.id,
  });

  const company = await db.orm.public.Company.where({ employerUserId: user.id })
    .select(
      "address",
      "employerUserId",
      "id",
      "industry",
      "registeredName",
      "source",
      "status"
    )
    .firstOrThrow();

  expect({
    address: company.address,
    employerUserId: company.employerUserId,
    industry: company.industry,
    registeredName: company.registeredName,
    source: company.source,
    status: company.status,
  }).toStrictEqual({
    address: "12 Mabini Street, Cebu City",
    employerUserId: user.id,
    industry: "Logistics",
    registeredName: "Cebu Harbor Logistics",
    source: "employer_registered",
    status: "draft",
  });

  const representative = await db.orm.public.CompanyRepresentative.where({
    userId: user.id,
  })
    .select("companyId", "email", "fullName", "userId")
    .firstOrThrow();

  expect(representative).toStrictEqual({
    companyId: company.id,
    email: REP_EMAIL,
    fullName: "Maria Santos",
    userId: user.id,
  });

  const acceptanceCount = await db.orm.public.PolicyAcceptance.where({
    privacyPolicyId: privacy.id,
    termsPolicyId: terms.id,
    userId: user.id,
  })
    .aggregate((a) => ({ total: a.count() }))
    .then((r) => r.total);

  expect(acceptanceCount).toBe(1);

  const secret = process.env["BETTER_AUTH_SECRET"] ?? "";

  if (secret === "") {
    throw new Error("Missing BETTER_AUTH_SECRET for signup verification.");
  }

  const verificationToken = await signJWT(
    { email: REP_EMAIL.toLowerCase(), userId: String(user.id) },
    secret,
    3600
  );

  const verified = await page.request.get(
    `/api/auth/verify-email?token=${encodeURIComponent(verificationToken)}`
  );

  expect(verified.ok()).toBe(true);

  const verifiedUser = await db.orm.public.User.where({ id: user.id })
    .select("emailVerified", "status")
    .firstOrThrow();

  expect(verifiedUser).toStrictEqual({
    emailVerified: true,
    status: "active",
  });

  const cookie = await createSignedSessionCookie(db, user.id);

  await page.context().addCookies([{ ...cookie, url: baseURL }]);
  await page.goto("/company-representative");
  expect(new URL(page.url()).pathname).toBe("/company-representative");
  await expect(
    page.getByRole("heading", {
      name: "Welcome, Maria Santos",
      exact: true,
    })
  ).toBeVisible();

  await db.close();
});
