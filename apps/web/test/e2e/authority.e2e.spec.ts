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
  const slug = `authority-${key}-${uniqueTag()}`;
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

const queueRow = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("article").filter({ hasText: name });

test("representative claims a verified host with authority evidence alone", async ({
  browser,
}) => {
  test.setTimeout(120_000);

  const url = guardE2eDatabase(e2eDatabaseUrl());
  const seeded = await seedAuthRolesFixture(url);
  const rep = await createRepresentative(url, seeded, "claim");
  const auditor = AUTH_ROLE_USERS.find((user) => user.role === "auditor");

  if (!auditor) {
    throw new Error("Missing role fixture");
  }

  const tag = uniqueTag();
  const hostName = `Larch Trading ${tag}`;
  const db = createPrisma(url);
  await db.company.create({
    data: {
      address: "Manila",
      contactEmail: `host@authority-${tag}.test`,
      contactPhone: "12345",
      industry: "Retail",
      institutionId: seeded.institution.id,
      registeredName: hostName,
      slug: `authority-host-${tag}`,
      source: "employer_registered",
      status: "verified",
    },
  });
  await db.$disconnect();

  const page = await browser.newPage();
  await page.setViewportSize({ width: 390, height: 844 });
  page.setDefaultTimeout(30_000);
  await signInWithMfa(page, rep.credentials);
  await page.getByRole("link", { name: "Company claims and changes" }).click();
  await page.getByLabel("Company name").fill(hostName);
  await page.getByRole("button", { name: "Search companies" }).click();
  await expect(page.getByRole("heading", { name: hostName })).toBeVisible();
  await page.getByLabel("Authority evidence").setInputFiles(evidenceFile);
  await page.getByRole("button", { name: "Claim company" }).click();
  await expect(
    page.getByText("Submitted for Auditor review", { exact: false })
  ).toBeVisible();

  const reviewer = await browser.newPage();
  await reviewer.setViewportSize({ width: 390, height: 844 });
  reviewer.setDefaultTimeout(30_000);
  await signInWithMfa(reviewer, { ...auditor, role: "auditor" });
  await reviewer.getByRole("link", { name: "Verification queue" }).click();
  const row = queueRow(reviewer, hostName);
  await row.getByRole("button", { name: "Claim request" }).click();
  await reviewer.getByRole("link", { name: "My reviews" }).click();
  await row.getByRole("link", { name: "Review request" }).click();
  await expect(
    reviewer.getByRole("img", { name: "Supporting evidence" })
  ).toBeVisible();
  await reviewer.getByLabel("Decision reason").fill("Authority confirmed");
  await reviewer.getByRole("button", { name: "Approve request" }).click();
  await expect(
    reviewer.getByText(`${hostName}: request approved.`)
  ).toBeVisible();
});

test("replacement keeps outgoing access until approval and transfers protected changes", async ({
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
  const hostName = `Replacement Host ${tag}`;
  const db = createPrisma(url);

  const host = await db.company.create({
    data: {
      address: "Old Address",
      contactEmail: `host@replacement-${tag}.test`,
      contactPhone: "12345",
      employerUserId: outgoing.user.id,
      industry: "Retail",
      institutionId: seeded.institution.id,
      registeredName: hostName,
      slug: `replacement-host-${tag}`,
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
      slug: `outgoing-rep-${tag}`,
      status: "active",
      userId: outgoing.user.id,
    },
  });

  const draft = await db.company.create({
    data: {
      address: "Draft Address",
      contactEmail: `draft@draft-${tag}.test`,
      contactPhone: "12345",
      employerUserId: incoming.user.id,
      industry: "Retail",
      institutionId: seeded.institution.id,
      registeredName: `Private Draft ${tag}`,
      slug: `private-draft-${tag}`,
      source: "employer_registered",
      status: "draft",
    },
  });

  await db.companyRepresentative.create({
    data: {
      companyId: draft.id,
      email: incoming.credentials.email,
      fullName: incoming.user.name,
      isAuthorizedRepresentative: false,
      slug: `draft-rep-${tag}`,
      status: "active",
      userId: incoming.user.id,
    },
  });
  await db.$disconnect();

  const outgoingPage = await browser.newPage();
  const incomingPage = await browser.newPage();
  const reviewer = await browser.newPage();

  await Promise.all([
    outgoingPage.setViewportSize({ width: 390, height: 844 }),
    incomingPage.setViewportSize({ width: 390, height: 844 }),
    reviewer.setViewportSize({ width: 390, height: 844 }),
  ]);
  outgoingPage.setDefaultTimeout(30_000);
  incomingPage.setDefaultTimeout(30_000);
  reviewer.setDefaultTimeout(30_000);

  await signInWithMfa(outgoingPage, outgoing.credentials);
  await outgoingPage
    .getByRole("link", { name: "Company claims and changes" })
    .click();
  await expect(
    outgoingPage.getByRole("heading", { name: hostName })
  ).toBeVisible();

  await signInWithMfa(incomingPage, incoming.credentials);
  await incomingPage
    .getByRole("link", { name: "Company claims and changes" })
    .click();
  await incomingPage.getByLabel("Company name").fill(hostName);
  await incomingPage.getByRole("button", { name: "Search companies" }).click();
  await expect(
    incomingPage.getByRole("heading", { name: hostName })
  ).toBeVisible();
  await incomingPage
    .getByLabel("Replacement reason")
    .fill("New authorized director");
  await incomingPage
    .getByLabel("Authority evidence")
    .setInputFiles(evidenceFile);
  await incomingPage
    .getByRole("button", { name: "Request replacement" })
    .click();
  await expect(
    incomingPage.getByText("Submitted for Auditor review", { exact: false })
  ).toBeVisible();

  await outgoingPage.reload();
  await expect(
    outgoingPage.getByRole("heading", { name: hostName })
  ).toBeVisible();

  await signInWithMfa(reviewer, { ...auditor, role: "auditor" });
  await reviewer.getByRole("link", { name: "Verification queue" }).click();
  const replacementRow = queueRow(reviewer, hostName);
  await replacementRow.getByRole("button", { name: "Claim request" }).click();
  await reviewer.getByRole("link", { name: "My reviews" }).click();
  await replacementRow.getByRole("link", { name: "Review request" }).click();
  await expect(
    reviewer.getByRole("img", { name: "Supporting evidence" })
  ).toBeVisible();
  await reviewer.getByLabel("Decision reason").fill("Successor confirmed");
  await reviewer.getByRole("button", { name: "Approve request" }).click();
  await expect(
    reviewer.getByText(`${hostName}: request approved.`)
  ).toBeVisible();

  await outgoingPage.goto("/company-representative");
  await expect(outgoingPage).toHaveURL(/\/login/u);

  await incomingPage.reload();
  await expect(
    incomingPage.getByRole("heading", { name: hostName })
  ).toBeVisible();
  await incomingPage.getByRole("radio", { name: "Registered address" }).click();
  await incomingPage.getByLabel("Proposed value").fill("500 Updated Avenue");
  await incomingPage.getByLabel("Correction reason").fill("Street corrected");
  await incomingPage
    .getByLabel(/Supporting evidence/u)
    .setInputFiles(evidenceFile);
  await incomingPage.getByRole("button", { name: "Submit correction" }).click();
  await expect(
    incomingPage.getByText("Submitted for Auditor review", { exact: false })
  ).toBeVisible();

  await reviewer.goto("/auditor/queue?view=unassigned&kind=change");
  const changeRow = queueRow(reviewer, hostName);
  await changeRow.getByRole("button", { name: "Claim request" }).click();
  await reviewer.getByRole("link", { name: "My reviews" }).click();
  await changeRow.getByRole("link", { name: "Review request" }).click();
  await expect(
    reviewer.getByText("Current approved value: Old Address")
  ).toBeVisible();
  await reviewer.getByLabel("Decision reason").fill("Address confirmed");
  await reviewer.getByRole("button", { name: "Approve request" }).click();
  await expect(
    reviewer.getByText(`${hostName}: request approved.`)
  ).toBeVisible();

  await incomingPage.reload();
  await expect(incomingPage.getByText("500 Updated Avenue")).toBeVisible();
});

test("student proposes a correction for an unrepresented host through Auditor review", async ({
  browser,
}) => {
  test.setTimeout(120_000);

  const url = guardE2eDatabase(e2eDatabaseUrl());
  const seeded = await seedAuthRolesFixture(url);
  const student = AUTH_ROLE_USERS.find((user) => user.role === "student");
  const auditor = AUTH_ROLE_USERS.find((user) => user.role === "auditor");

  if (!student || !auditor) {
    throw new Error("Missing role fixture");
  }

  const tag = uniqueTag();
  const hostName = `Student Correction Host ${tag}`;
  const db = createPrisma(url);
  await db.company.create({
    data: {
      address: "10 Old Road",
      contactEmail: `host@correction-${tag}.test`,
      contactPhone: "12345",
      industry: "Retail",
      institutionId: seeded.institution.id,
      registeredName: hostName,
      slug: `student-correction-host-${tag}`,
      source: "employer_registered",
      status: "verified",
    },
  });
  await db.$disconnect();

  const page = await browser.newPage();
  await page.setViewportSize({ width: 390, height: 844 });
  page.setDefaultTimeout(30_000);
  await signInWithMfa(page, { ...student, role: "student" });
  await page.goto("/student/authority");
  await page.getByLabel("Company name").fill(hostName);
  await page.getByRole("button", { name: "Search companies" }).click();
  await expect(page.getByRole("heading", { name: hostName })).toBeVisible();
  await page.getByLabel("Proposed value").fill("75 Corrected Road");
  await page.getByLabel("Correction reason").fill("Street number is wrong");
  await page.getByLabel(/Supporting evidence/u).setInputFiles(evidenceFile);
  await page.getByRole("button", { name: "Submit correction" }).click();
  await expect(
    page.getByText("Submitted for Auditor review", { exact: false })
  ).toBeVisible();

  const reviewer = await browser.newPage();
  await reviewer.setViewportSize({ width: 390, height: 844 });
  reviewer.setDefaultTimeout(30_000);
  await signInWithMfa(reviewer, { ...auditor, role: "auditor" });
  await reviewer.getByRole("link", { name: "Verification queue" }).click();
  const row = queueRow(reviewer, hostName);
  await row.getByRole("button", { name: "Claim request" }).click();
  await reviewer.getByRole("link", { name: "My reviews" }).click();
  await row.getByRole("link", { name: "Review request" }).click();
  await expect(
    reviewer.getByRole("img", { name: "Supporting evidence" })
  ).toBeVisible();
  await reviewer.getByLabel("Decision reason").fill("Address confirmed");
  await reviewer.getByRole("button", { name: "Approve request" }).click();
  await expect(
    reviewer.getByText(`${hostName}: request approved.`)
  ).toBeVisible();

  await page.goto(`/student/authority?search=${encodeURIComponent(hostName)}`);
  await expect(page.getByText("75 Corrected Road")).toBeVisible();
});
