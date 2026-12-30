import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";

import { signInWithMfa } from "./admin.fixture";
import { AUTH_ROLE_USERS, seedAuthRolesFixture } from "./auth-roles.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

const evidenceFile = fileURLToPath(
  new URL("../registration-1.jpg", import.meta.url)
);

const uniqueTag = () => randomUUID().slice(0, 8);

const createRepresentative = async (
  url: string,
  seeded: Awaited<ReturnType<typeof seedAuthRolesFixture>>,
  key: string
) => {
  const db = createPrismaClient({ DATABASE_URL: url });
  const slug = `vacancy-${key}-${uniqueTag()}`;
  const email = `${slug}@catalyst.seed`;
  const name = `${key} Representative`;
  const password = "RoleEmployer1234!";

  try {
    const user = await db.user.create({
      data: {
        archivedAt: null,
        banned: false,
        birthday: new Date("1990-04-05"),
        email,
        emailVerified: true,
        gender: "Female",
        givenName: key,
        institutionId: seeded.institution.id,
        mustChangePassword: false,
        name,
        phoneNumber: "09171234567",
        role: "company_representative",
        slug,
        status: "active",
        surname: "Representative",
        termsPolicyId: seeded.termsPolicy.id,
      },
    });

    await db.account.create({
      data: {
        accountId: String(user.id),
        password: await hashPassword(password),
        providerId: "credential",
        userId: user.id,
      },
    });
    await db.policyAcceptance.create({
      data: {
        privacyPolicyId: seeded.privacyPolicy.id,
        termsPolicyId: seeded.termsPolicy.id,
        userId: user.id,
      },
    });

    return {
      credentials: {
        email,
        home: "/company-representative",
        name,
        password,
        role: "company_representative" as const,
      },
      user,
    };
  } finally {
    await db.$disconnect();
  }
};

const createPrisma = (url: string) => createPrismaClient({ DATABASE_URL: url });

test("auditor vacancy creates a vacancy that a successor can claim and restore", async ({
  browser,
}) => {
  test.setTimeout(180_000);

  const url = guardE2eDatabase(e2eDatabaseUrl());
  const seeded = await seedAuthRolesFixture(url);
  const outgoing = await createRepresentative(url, seeded, "outgoing");
  const incoming = await createRepresentative(url, seeded, "incoming");
  const auditor = AUTH_ROLE_USERS.find((user) => user.role === "auditor");

  if (!auditor) {
    throw new Error("Missing role fixture");
  }

  const tag = uniqueTag();
  const hostName = `Vacancy Host ${tag}`;
  const companySlug = `vacancy-host-${tag}`;
  const db = createPrisma(url);

  const host = await db.company.create({
    data: {
      address: "Manila",
      contactEmail: outgoing.credentials.email,
      contactPhone: "12345",
      employerUserId: outgoing.user.id,
      industry: "Retail",
      institutionId: seeded.institution.id,
      registeredName: hostName,
      slug: companySlug,
      source: "employer_registered",
      status: "verified",
    },
  });

  await db.companyRepresentative.create({
    data: {
      companyId: host.id,
      email: outgoing.credentials.email,
      fullName: outgoing.user.name,
      isAuthorizedRepresentative: true,
      slug: `vacancy-outgoing-${tag}`,
      status: "active",
      userId: outgoing.user.id,
    },
  });
  await db.$disconnect();

  const auditorPage = await browser.newPage();
  auditorPage.setDefaultTimeout(30_000);
  await signInWithMfa(auditorPage, { ...auditor, role: "auditor" });
  await auditorPage.goto(`/auditor/companies/${companySlug}`, {
    waitUntil: "networkidle",
  });
  await expect(
    auditorPage.getByRole("heading", { name: hostName })
  ).toBeVisible();
  await expect(auditorPage.getByText(outgoing.user.name)).toBeVisible();
  await auditorPage
    .getByRole("button", { name: "Vacate representative" })
    .click();
  const dialog = auditorPage.getByRole("dialog");
  await dialog
    .getByLabel("Vacancy reason")
    .fill("Representative left the company.");
  await dialog.getByRole("button", { name: "Vacate representative" }).click();
  await expect(
    auditorPage.getByText("Representative vacancy").first()
  ).toBeVisible();
  await expect(
    auditorPage
      .getByText(
        "Recruitment is paused until an eligible successor is approved.",
        { exact: false }
      )
      .first()
  ).toBeVisible();

  const repPage = await browser.newPage();
  await repPage.setViewportSize({ width: 390, height: 844 });
  repPage.setDefaultTimeout(30_000);
  await signInWithMfa(repPage, incoming.credentials);
  await repPage
    .getByRole("link", { name: "Company claims and changes" })
    .click();
  await repPage.getByLabel("Company name").fill(hostName);
  await repPage.getByRole("button", { name: "Search companies" }).click();
  await expect(repPage.getByRole("heading", { name: hostName })).toBeVisible();
  await repPage.getByLabel("Authority evidence").setInputFiles(evidenceFile);
  await repPage.getByRole("button", { name: "Claim company" }).click();
  await expect(
    repPage.getByText("Submitted for Auditor review", { exact: false })
  ).toBeVisible();

  const reviewer = await browser.newPage();
  await reviewer.setViewportSize({ width: 390, height: 844 });
  reviewer.setDefaultTimeout(30_000);
  await signInWithMfa(reviewer, { ...auditor, role: "auditor" });
  await reviewer.getByRole("link", { name: "Verification queue" }).click();
  const row = reviewer.getByRole("article").filter({ hasText: hostName });
  await row.getByRole("button", { name: "Claim request" }).click();
  await reviewer.getByRole("link", { name: "My reviews" }).click();
  const claimRow = reviewer.getByRole("article").filter({ hasText: hostName });
  await claimRow.getByRole("link", { name: "Review request" }).click();
  await expect(
    reviewer.getByRole("img", { name: "Supporting evidence" })
  ).toBeVisible();
  await reviewer.getByLabel("Decision reason").fill("Authority confirmed");
  await reviewer.getByRole("button", { name: "Approve request" }).click();
  await expect(
    reviewer.getByText(`${hostName}: request approved.`)
  ).toBeVisible();

  const verifyDb = createPrisma(url);

  const company = await verifyDb.company.findUniqueOrThrow({
    where: { id: host.id },
  });

  const activeRep = await verifyDb.companyRepresentative.findFirstOrThrow({
    where: {
      companyId: host.id,
      isAuthorizedRepresentative: true,
      status: "active",
      userId: incoming.user.id,
    },
  });

  const oldAccount = await verifyDb.user.findUniqueOrThrow({
    where: { id: outgoing.user.id },
  });

  expect(company.employerUserId).toBe(incoming.user.id);
  expect(company.vacantAt).toBeNull();
  expect(company.status).toBe("verified");
  expect(company.suspendedAt).toBeNull();
  expect(activeRep.userId).toBe(incoming.user.id);
  expect(oldAccount.status).toBe("deactivated");
  expect(oldAccount.banned).toBeTruthy();
  await verifyDb.$disconnect();
});
