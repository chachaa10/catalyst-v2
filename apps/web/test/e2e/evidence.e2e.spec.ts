import { fileURLToPath } from "node:url";

import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";

import { signInWithMfa } from "./admin.fixture";
import { seedAuthRolesFixture } from "./auth-roles.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

const deadline = "2027-12-31";

const seedEvidenceFixture = async () => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  const seeded = await seedAuthRolesFixture(url);

  const auditor = seeded.users.find((user) => user.role === "auditor");

  if (!auditor) {
    throw new Error("Missing role fixture");
  }

  const db = createPrismaClient({ DATABASE_URL: url });
  const repPassword = "RoleEvidence1234!";

  const repFields = {
    archivedAt: null,
    banned: false,
    birthday: new Date("2003-04-05"),
    email: "evidence.representative@catalyst.seed",
    emailVerified: true,
    gender: "Female",
    givenName: "Evidence",
    institutionId: seeded.institution.id,
    mustChangePassword: false,
    name: "Evidence Representative",
    phoneNumber: "09171234567",
    role: "company_representative" as const,
    status: "active" as const,
    surname: "Representative",
    termsPolicyId: seeded.termsPolicy.id,
  };

  const rep = await db.user.upsert({
    where: { slug: "e2e-evidence-rep" },
    create: { slug: "e2e-evidence-rep", ...repFields },
    update: repFields,
  });

  const repPasswordHash = await hashPassword(repPassword);

  await db.account.upsert({
    where: {
      providerId_accountId: {
        accountId: String(rep.id),
        providerId: "credential",
      },
    },
    create: {
      accountId: String(rep.id),
      password: repPasswordHash,
      providerId: "credential",
      userId: rep.id,
    },
    update: { password: repPasswordHash },
  });

  await db.policyAcceptance.upsert({
    where: {
      userId_termsPolicyId_privacyPolicyId: {
        privacyPolicyId: seeded.privacyPolicy.id,
        termsPolicyId: seeded.termsPolicy.id,
        userId: rep.id,
      },
    },
    create: {
      privacyPolicyId: seeded.privacyPolicy.id,
      termsPolicyId: seeded.termsPolicy.id,
      userId: rep.id,
    },
    update: {},
  });
  await db.evidenceVersion.deleteMany({
    where: { reference: { startsWith: "REN-" } },
  });
  await db.evidenceObligation.deleteMany({});
  await db.evidenceRule.deleteMany({});
  await db.verificationEvent.deleteMany({
    where: { reference: { startsWith: "REN-" } },
  });
  await db.verificationRequest.deleteMany({ where: { kind: "renewal" } });

  const company = await db.company.upsert({
    where: { slug: "e2e-evidence-company" },
    update: {
      archivedAt: null,
      employerUserId: rep.id,
      institutionId: seeded.institution.id,
      status: "verified",
    },
    create: {
      address: "Manila",
      contactEmail: rep.email,
      contactPhone: "12345",
      employerUserId: rep.id,
      industry: "Technology",
      institutionId: seeded.institution.id,
      registeredName: "Cedar Evidence Co",
      slug: "e2e-evidence-company",
      source: "employer_registered",
      status: "verified",
    },
  });

  await db.companyRepresentative.upsert({
    where: { slug: "e2e-evidence-representative" },
    update: {
      companyId: company.id,
      email: rep.email,
      fullName: rep.name,
      isAuthorizedRepresentative: true,
      status: "active",
      userId: rep.id,
    },
    create: {
      companyId: company.id,
      email: rep.email,
      fullName: rep.name,
      isAuthorizedRepresentative: true,
      jobTitle: "Director",
      slug: "e2e-evidence-representative",
      status: "active",
      userId: rep.id,
    },
  });

  await db.$disconnect();

  return {
    auditor,
    rep: { ...rep, home: "/company-representative", password: repPassword },
  };
};

test("Auditor publishes a checklist and reviews a representative evidence renewal with protected preview", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);

  page.setDefaultTimeout(60_000);

  const { auditor, rep } = await seedEvidenceFixture();

  const proof = fileURLToPath(
    new URL("../registration-1.jpg", import.meta.url)
  );

  const replacement = fileURLToPath(
    new URL("../registration-2.jpg", import.meta.url)
  );

  await signInWithMfa(page, { ...auditor, role: "auditor" });
  await page.getByRole("link", { name: "Evidence renewals" }).click();
  await page.getByLabel("Requirement name").fill("Renewal Permit");
  await page
    .getByLabel("Submission instructions")
    .fill("Upload the current permit.");
  await page.getByLabel("Organization types (optional)").fill("*");
  await page
    .getByRole("combobox", { name: "Applicability", exact: true })
    .click();
  await page
    .getByRole("option", { name: "All companies", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Allowed formats", exact: true })
    .click();
  await page.getByRole("option", { name: "JPEG and PNG", exact: true }).click();
  await page.getByLabel("Size limit (KB)").fill("500");
  await page
    .getByLabel("Correction instructions")
    .fill("Replace blurred scans with a clear copy.");
  await page.getByLabel("Justification").fill("Annual permit review policy.");
  await page.getByRole("button", { name: "Publish version" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Published Renewal Permit version 1." })
  ).toBeVisible();

  await page.getByRole("combobox", { name: "Company", exact: true }).click();
  await page
    .getByRole("option", { name: "Cedar Evidence Co", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Evidence requirement", exact: true })
    .click();
  await page
    .getByRole("option", { name: "Renewal Permit version 1", exact: true })
    .click();
  await page.getByRole("button", { name: "Send compliance request" }).click();
  await expect(
    page.getByRole("status").filter({
      hasText:
        "Sent a separate compliance request to Cedar Evidence Co for Renewal Permit version 1.",
    })
  ).toBeVisible();

  const repPage = await browser.newPage();
  repPage.setDefaultTimeout(60_000);
  await signInWithMfa(repPage, { ...rep, role: "company_representative" });
  await repPage.getByRole("link", { name: "Evidence renewals" }).click();
  await expect(
    repPage.getByText("Cedar Evidence Co · Renewal Permit version 1")
  ).toBeVisible();
  await repPage
    .getByLabel("Evidence file for Renewal Permit")
    .setInputFiles(proof);
  await repPage.getByLabel("New expiry for Renewal Permit").fill(deadline);
  await repPage
    .getByRole("button", { name: "Submit evidence for Renewal Permit" })
    .click();
  await expect(
    repPage.getByRole("status").filter({
      hasText: /Submitted evidence for Renewal Permit version 1: REN-/u,
    })
  ).toBeVisible();

  await page.goto(new URL("/auditor/queue?view=unassigned", page.url()).href);

  const row = page
    .getByRole("article")
    .filter({ hasText: "Cedar Evidence Co" });

  await row.getByRole("button", { name: "Claim request" }).click();
  await page.getByRole("link", { name: "My reviews" }).click();
  await row.getByRole("link", { name: "Review renewal" }).click();
  await expect(
    page.getByRole("heading", { name: /Review renewal · REN-/u })
  ).toBeVisible();

  const preview = page.getByRole("img", {
    name: "Evidence preview for Renewal Permit",
  });

  await expect(preview).toBeVisible();
  const previewUrl = await preview.getAttribute("src");
  const asset = new URL(previewUrl ?? "", page.url());
  const imageResponse = await page.request.get(asset.href);
  expect(imageResponse.status()).toBe(200);
  expect(imageResponse.headers()["content-type"]).toBe("image/jpeg");
  const original = await page.request.get(`${asset.href}&download=original`);
  expect(original.status()).toBe(404);
  const repDenied = await repPage.request.get(asset.href, { maxRedirects: 0 });
  expect(repDenied.status()).not.toBe(200);

  await page
    .getByLabel("Feedback for correction")
    .fill("Replace the blurred permit.");
  await page.getByRole("button", { name: "Return for correction" }).click();
  await expect(page).toHaveURL(/queue\?view=revision/u);

  await repPage.reload();
  await expect(
    repPage.getByText("Correction feedback: Replace the blurred permit.")
  ).toBeVisible();
  await repPage
    .getByLabel("Evidence file for Renewal Permit")
    .setInputFiles(replacement);
  await repPage.getByLabel("New expiry for Renewal Permit").fill(deadline);
  await repPage
    .getByRole("button", { name: "Submit evidence for Renewal Permit" })
    .click();
  await expect(
    repPage.getByRole("status").filter({
      hasText:
        /Submitted evidence for Renewal Permit version 1: REN-.* revision 2/u,
    })
  ).toBeVisible();

  await page.goto(new URL("/auditor/queue?view=resubmitted", page.url()).href);

  const resubmitted = page
    .getByRole("article")
    .filter({ hasText: "Cedar Evidence Co" });

  await resubmitted.getByRole("link", { name: "Review renewal" }).click();
  await page.getByRole("button", { name: "Approve evidence" }).click();
  await expect(page).toHaveURL(/queue\?view=completed/u);
  await expect(page.getByText(/Evidence approved/u)).toBeVisible();

  await repPage.reload();
  await expect(repPage.getByText(`Expiry: ${deadline}`)).toBeVisible();
  await expect(repPage.getByText("Current", { exact: true })).toBeVisible();
  await repPage.close();
});
