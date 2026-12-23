import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";
import { signJWT } from "better-auth/crypto";

import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { createSignedSessionCookie } from "./session.fixture";

const REP_EMAIL = "maria.santos@cebuharbor.test";
const REP_PASSWORD = "HarborPass1234!";

test("a company representative self-registers, verifies email and reaches the role home", async ({
  page,
}) => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  const db = createPrismaClient({ DATABASE_URL: url });

  const terms = await db.policyDocument.findUniqueOrThrow({
    where: { slug: "e2e-terms-and-conditions-v1" },
  });

  const privacy = await db.policyDocument.findUniqueOrThrow({
    where: { slug: "e2e-data-privacy-notice-v1" },
  });

  const existing = await db.user.findUnique({
    select: { id: true },
    where: { email: REP_EMAIL },
  });

  if (existing !== null) {
    await db.company.deleteMany({ where: { employerUserId: existing.id } });
    await db.policyAcceptance.deleteMany({ where: { userId: existing.id } });
    await db.account.deleteMany({ where: { userId: existing.id } });
    await db.session.deleteMany({ where: { userId: existing.id } });
    await db.user.delete({ where: { id: existing.id } });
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

  const user = await db.user.findUniqueOrThrow({
    select: {
      emailVerified: true,
      givenName: true,
      id: true,
      role: true,
      status: true,
      surname: true,
      termsPolicyId: true,
    },
    where: { email: REP_EMAIL },
  });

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

  const company = await db.company.findFirstOrThrow({
    select: {
      address: true,
      employerUserId: true,
      id: true,
      industry: true,
      registeredName: true,
      source: true,
      status: true,
    },
    where: { employerUserId: user.id },
  });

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

  const representative = await db.companyRepresentative.findFirstOrThrow({
    select: { companyId: true, email: true, fullName: true, userId: true },
    where: { userId: user.id },
  });

  expect(representative).toStrictEqual({
    companyId: company.id,
    email: REP_EMAIL,
    fullName: "Maria Santos",
    userId: user.id,
  });

  const acceptanceCount = await db.policyAcceptance.count({
    where: {
      privacyPolicyId: privacy.id,
      termsPolicyId: terms.id,
      userId: user.id,
    },
  });

  expect(acceptanceCount).toBe(1);

  const secret = process.env.BETTER_AUTH_SECRET ?? "";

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

  const verifiedUser = await db.user.findUniqueOrThrow({
    select: { emailVerified: true, status: true },
    where: { id: user.id },
  });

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

  await db.$disconnect();
});
