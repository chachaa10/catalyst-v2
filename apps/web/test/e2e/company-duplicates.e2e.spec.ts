import { fileURLToPath } from "node:url";

import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";

import { signInWithMfa } from "./admin.fixture";
import { AUTH_ROLE_USERS, seedAuthRolesFixture } from "./auth-roles.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

const url = guardE2eDatabase(e2eDatabaseUrl());
const db = createPrismaClient({ DATABASE_URL: url });

let seeded: Awaited<ReturnType<typeof seedAuthRolesFixture>>;

test.beforeAll(async () => {
  seeded = await seedAuthRolesFixture(url);
});

test.afterAll(async () => {
  await db.$disconnect();
});

test("Auditor compares possible duplicates and confirms a duplicate without merging", async ({
  browser,
}) => {
  test.setTimeout(240_000);

  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const auditor = AUTH_ROLE_USERS.find((user) => user.role === "auditor");

  const existingRep = AUTH_ROLE_USERS.find(
    (user) => user.role === "company_representative"
  );

  if (!auditor || !existingRep) {
    throw new Error("Missing role fixture");
  }

  const auditorUser = await db.user.findUniqueOrThrow({
    where: { slug: auditor.slug },
  });

  const existingRepUser = await db.user.findUniqueOrThrow({
    where: { slug: existingRep.slug },
  });

  const password = "RoleEmployer1234!";
  const emailDomain = `m${suffix}.example`;
  const repEmail = `duplicate.rep.${suffix}@${emailDomain}`;

  const rep = await db.user.create({
    data: {
      archivedAt: null,
      banned: false,
      birthday: new Date("2003-04-05"),
      email: repEmail,
      emailVerified: true,
      gender: "Female",
      givenName: "Duplicate",
      institutionId: seeded.institution.id,
      mustChangePassword: false,
      name: "Duplicate Representative",
      phoneNumber: "09171234567",
      role: "company_representative",
      slug: `e2e-duplicate-rep-${suffix}`,
      status: "active",
      surname: "Representative",
      termsPolicyId: seeded.termsPolicy.id,
    },
  });

  await db.account.create({
    data: {
      accountId: String(rep.id),
      password: await hashPassword(password),
      providerId: "credential",
      userId: rep.id,
    },
  });
  await db.policyAcceptance.create({
    data: {
      privacyPolicyId: seeded.privacyPolicy.id,
      termsPolicyId: seeded.termsPolicy.id,
      userId: rep.id,
    },
  });

  const existingName = `Cedar Works ${suffix}`;
  const existingRegistration = `CW-${suffix}`;
  const existingRegistrationReference = `REG-E2E-CEDAR-${suffix}`;
  const duplicateAddress = `11 Duplicate Road ${suffix}`;

  const existing = await db.company.create({
    data: {
      address: duplicateAddress,
      contactEmail: `cedar-${suffix}@${emailDomain}`,
      contactPhone: "09170000001",
      industry: "Design",
      institutionId: seeded.institution.id,
      registeredName: existingName,
      registrationNumber: existingRegistration,
      slug: `e2e-duplicate-cedar-${suffix}`,
      source: "employer_registered",
      status: "verified",
      submittedById: existingRepUser.id,
      verifiedAt: new Date(),
      verifiedById: auditorUser.id,
    },
  });

  await db.companyBranch.createMany({
    data: [
      { address: "East Branch", companyId: existing.id },
      { address: "West Branch", companyId: existing.id },
    ],
  });
  await db.verificationRequest.create({
    data: {
      applicantId: existingRepUser.id,
      city: "Manila",
      companyName: existingName,
      completedAt: new Date(),
      duplicates: [],
      industry: "Design",
      institutionId: seeded.institution.id,
      kind: "registration",
      missing: [],
      organizationType: "Corporation",
      ownerId: auditorUser.id,
      province: "Metro Manila",
      reference: existingRegistrationReference,
      status: "approved",
    },
  });
  await db.registrationVersion.create({
    data: {
      companyId: existing.id,
      payload: JSON.stringify({
        address: existing.address,
        branches: "East Branch\nWest Branch",
        companyName: existingName,
        registrationNumber: existingRegistration,
      }),
      reference: existingRegistrationReference,
      revision: 1,
    },
  });
  await db.verificationEvent.create({
    data: {
      action: "approve",
      actorId: auditorUser.id,
      ownerId: auditorUser.id,
      reference: existingRegistrationReference,
      text: JSON.stringify({ message: "Approved" }),
    },
  });

  const ownName = `Maple Studio ${suffix}`;
  const ownRegistration = `MS-${suffix}`;

  const proof = fileURLToPath(
    new URL("../registration-1.jpg", import.meta.url)
  );

  const page = await browser.newPage();

  page.setDefaultTimeout(60_000);
  await signInWithMfa(page, {
    email: repEmail,
    home: "/company-representative",
    password,
    role: "company_representative",
  });
  await page.getByRole("link", { name: "Company registration" }).click();
  await page.locator("#search").fill("Maple");
  await page.getByRole("button", { name: "Search companies" }).click();
  await page.locator("#companyName").fill(ownName);
  await page.locator("#registrationNumber").fill(ownRegistration);
  await page.locator("#industry").fill("Design");
  await page.locator("#organizationType").fill("Corporation");
  await page.locator("#city").fill("Manila");
  await page.locator("#province").fill("Metro Manila");
  await page.locator("#address").fill(duplicateAddress);
  await page.locator("#contactPhone").fill("09170000002");
  await page.locator("#contactEmail").fill(`maple-${suffix}@${emailDomain}`);
  await page.locator("#fullName").fill("Mia Cruz");
  await page.locator("#jobTitle").fill("Director");
  await page.locator("#branches").fill("North\nSouth");
  await page.locator("#business").setInputFiles(proof);
  await page.locator("#authority").setInputFiles(proof);
  await page.locator("#declare").click();
  await page.getByRole("button", { name: "Submit registration" }).click();
  await expect(
    page.getByText("Submitted for combined review:", { exact: false })
  ).toBeVisible();

  const reviewer = await browser.newPage();

  reviewer.setDefaultTimeout(60_000);
  await signInWithMfa(reviewer, { ...auditor, role: "auditor" });
  await reviewer.goto("/auditor/queue?view=unassigned");
  const row = reviewer.getByRole("article").filter({ hasText: ownName });
  await expect(row).toContainText(existingName);
  await row.getByRole("button", { name: "Claim request" }).click();
  await reviewer.getByRole("link", { name: "My reviews" }).click();
  await row.getByRole("link", { name: "Review registration" }).click();

  await expect(
    reviewer.getByRole("heading", { name: "Possible duplicate companies" })
  ).toBeVisible();
  const incoming = reviewer.getByRole("region", { name: "This submission" });

  const candidate = reviewer.getByRole("region", {
    name: `Candidate: ${existingName}`,
  });

  await expect(incoming).toContainText(ownName);
  await expect(incoming).toContainText(ownRegistration);
  await expect(candidate).toContainText(existingName);
  await expect(candidate).toContainText(existingRegistration);
  await expect(candidate).toContainText("East Branch, West Branch");
  await expect(candidate).toContainText("Approved");
  await reviewer.getByLabel("Resolution note (optional)").fill("Same address");
  await reviewer.getByRole("button", { name: "Confirm duplicate" }).click();
  await expect(
    reviewer.getByText("Both company records remain separate.", {
      exact: false,
    })
  ).toBeVisible();
  await expect(reviewer.getByText("Confirmed duplicate")).toBeVisible();

  const duplicateCompany = await db.company.findFirstOrThrow({
    where: { registeredName: ownName, institutionId: seeded.institution.id },
  });

  const duplicateVersion = await db.registrationVersion.findFirstOrThrow({
    where: { companyId: duplicateCompany.id },
    orderBy: { id: "desc" },
  });

  const [originalCompany, audit] = await Promise.all([
    db.company.findUniqueOrThrow({ where: { id: existing.id } }),
    db.auditLog.findFirst({
      where: {
        action: "company.duplicate.confirm",
        entitySlug: duplicateVersion.reference,
        reason: "Same address",
      },
      orderBy: { id: "desc" },
    }),
  ]);

  expect(originalCompany.status).toBe("verified");
  expect(duplicateCompany.status).toBe("pending_verification");
  expect(originalCompany.mergedIntoId).toBeNull();
  expect(duplicateCompany.mergedIntoId).toBeNull();
  expect(audit).not.toBeNull();

  await page.goto("/company-representative/registration");
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(existingName)).toHaveCount(0);
  await expect(page.getByText(existingRegistration)).toHaveCount(0);
  await reviewer.close();
  await page.close();
});
