import { createPrismaClient } from "@catalyst-v2/db";
import type { Page } from "@playwright/test";

import { or } from "../orm-client";
import { seedAuthRolesFixture } from "./auth-roles.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expect, test } from "./rate-limit.fixture";
import { createSignedSessionCookie } from "./session.fixture";

const archiveCompanySlug = "e2e-archive-company";
const blockedCompanySlug = "e2e-archive-blocked";
const blockedPostingSlug = "e2e-archive-blocked-posting";

const seedArchiveFixture = async () => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  const seeded = await seedAuthRolesFixture(url);
  const auditor = seeded.users.find((user) => user.role === "auditor");

  const representative = seeded.users.find(
    (user) => user.role === "company_representative"
  );

  if (!auditor || !representative) {
    throw new Error("Missing role fixture");
  }

  const db = createPrismaClient({ DATABASE_URL: url });
  const now = new Date();
  const activity = new Date(now.getTime() - 3 * 86_400_000);

  await db.orm.public.AuditLog.where((x) =>
    or(x.entitySlug.eq(archiveCompanySlug), x.entitySlug.eq(blockedCompanySlug))
  ).deleteAll();
  await db.orm.public.Notification.where((x) =>
    or(
      x.subjectSlug.eq(archiveCompanySlug),
      x.subjectSlug.eq(blockedCompanySlug)
    )
  ).deleteAll();
  await db.orm.public.Posting.where((x) =>
    x.slug.in([blockedPostingSlug, "e2e-archive-activity"])
  ).deleteAll();
  await db.orm.public.EvidenceObligation.where((x) =>
    x.company.some((r) => r.slug.in([archiveCompanySlug, blockedCompanySlug]))
  ).deleteAll();

  const company = await db.orm.public.Company.upsert({
    create: {
      address: "Manila",
      contactEmail: representative.email,
      contactPhone: "12345",
      employerUserId: representative.id,
      industry: "Technology",
      institutionId: seeded.institution.id,
      registeredName: "E2E Archive Company",
      slug: archiveCompanySlug,
      source: "employer_registered",
      status: "verified",
    },
    update: {
      archivedAt: null,
      archivedById: null,
      archivedFromStatus: null,
      archiveReason: null,
      employerUserId: representative.id,
      institutionId: seeded.institution.id,
      registeredName: "E2E Archive Company",
      restorationPending: false,
      status: "verified",
    },
    conflictOn: ["slug"],
  });

  const blockedCompany = await db.orm.public.Company.upsert({
    create: {
      address: "Manila",
      contactEmail: representative.email,
      contactPhone: "12345",
      employerUserId: null,
      industry: "Technology",
      institutionId: seeded.institution.id,
      registeredName: "E2E Archive Blocked Company",
      slug: blockedCompanySlug,
      source: "employer_registered",
      status: "verified",
    },
    update: {
      archivedAt: null,
      archivedById: null,
      archivedFromStatus: null,
      archiveReason: null,
      employerUserId: null,
      institutionId: seeded.institution.id,
      registeredName: "E2E Archive Blocked Company",
      restorationPending: false,
      status: "verified",
    },
    conflictOn: ["slug"],
  });

  await db.orm.public.CompanyRepresentative.upsert({
    create: {
      companyId: company.id,
      email: representative.email,
      fullName: representative.name,
      isAuthorizedRepresentative: true,
      jobTitle: "Director",
      slug: "e2e-archive-representative",
      status: "active",
      userId: representative.id,
    },
    update: {
      companyId: company.id,
      email: representative.email,
      fullName: representative.name,
      isAuthorizedRepresentative: true,
      status: "active",
      userId: representative.id,
    },
    conflictOn: ["slug"],
  });

  await db.orm.public.Posting.create({
    availableSlots: 2,
    closedAt: activity,
    companyId: company.id,
    createdAt: activity,
    createdById: representative.id,
    deadline: new Date(activity.getTime() + 10 * 86_400_000)
      .toISOString()
      .slice(0, 10),
    description: "A closed posting that records recent recruitment activity.",
    location: "Manila",
    positionTitle: "Former Opening",
    publishedAt: activity,
    slug: "e2e-archive-activity",
    status: "closed",
    updatedAt: activity,
    workArrangement: "onsite",
  });
  await db.orm.public.Posting.create({
    availableSlots: 2,
    companyId: blockedCompany.id,
    createdById: representative.id,
    deadline: new Date(now.getTime() + 10 * 86_400_000)
      .toISOString()
      .slice(0, 10),
    description: "An active posting that blocks company archival.",
    expectedStartDate: new Date(now.getTime() + 20 * 86_400_000)
      .toISOString()
      .slice(0, 10),
    location: "Manila",
    positionTitle: "Blocking Opening",
    publishedAt: now,
    slug: blockedPostingSlug,
    status: "published",
    workArrangement: "onsite",
  });

  return { auditor, db };
};

const signIn = async (
  page: Page,
  db: ReturnType<typeof createPrismaClient>,
  userId: bigint
) => {
  const cookie = await createSignedSessionCookie(db, userId);

  await page.context().addCookies([{ ...cookie, url: baseURL }]);
};

test("Auditor archives and restores a company from the company directory", async ({
  browser,
}) => {
  test.setTimeout(120_000);

  const { auditor, db } = await seedArchiveFixture();
  const page = await browser.newPage();
  page.setDefaultTimeout(15_000);

  try {
    await signIn(page, db, auditor.id);
    await page.goto("/auditor");
    await page
      .locator("#auditor-content")
      .getByRole("link", { name: "Company reports" })
      .click();
    await page.getByLabel("Company name (optional)").fill("E2E Archive");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(
      page.getByRole("heading", { name: "Company registry · 2 companies" })
    ).toBeVisible();

    const denied = await page.request.get(
      "/auditor/reports/export?columns=internalNotes,verificationAttachments"
    );

    expect(denied.status()).toBe(403);

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Download CSV" }).click(),
    ]);

    expect(download.suggestedFilename()).toBe("registry.csv");
    await page.goto("/auditor");
    await page.waitForLoadState("networkidle");
    await page
      .locator("#auditor-content")
      .getByRole("link", { name: "Company directory", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Company directory" })
    ).toBeVisible();
    await page.getByLabel("Search companies (optional)").fill("E2E Archive");
    await page.getByRole("button", { name: "Filter" }).click();
    await expect(page.getByText("E2E Archive Company").first()).toBeVisible();
    await expect(page.getByText("Verified").first()).toBeVisible();
    await page
      .getByRole("link", { name: "Open E2E Archive Company", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "E2E Archive Company" })
    ).toBeVisible();

    await page.getByRole("button", { name: "Archive company" }).click();
    const archiveDialog = page.getByRole("alertdialog");
    await archiveDialog.getByLabel("Archive reason").fill("Retired host");
    await archiveDialog
      .getByRole("button", { name: "Archive company" })
      .click();
    await expect(
      page.getByText("Company archived", { exact: true }).first()
    ).toBeVisible();
    await expect(
      page.getByText("E2E Archive Company is archived.").first()
    ).toBeVisible();
    await expect(
      page.getByText("Archived", { exact: true }).first()
    ).toBeVisible();

    await page.getByRole("button", { name: "Restore company" }).click();
    const restoreDialog = page.getByRole("alertdialog");
    await restoreDialog
      .getByLabel("Restoration reason")
      .fill("Operations resume");
    await restoreDialog
      .getByRole("button", { name: "Restore company" })
      .click();
    await expect(
      page.getByText("Company restored", { exact: true }).first()
    ).toBeVisible();
    await expect(
      page
        .getByText(
          "E2E Archive Company is restored to Verified. The previous approval is reused because all applicable evidence is valid."
        )
        .first()
    ).toBeVisible();
    await expect(
      page.getByText("Company archived", { exact: true }).first()
    ).toBeVisible();
    await expect(
      page.getByText("Company restored", { exact: true }).first()
    ).toBeVisible();
  } finally {
    await page.close();
    await db.close();
  }
});

test("Auditor sees archival blockers instead of an archive action", async ({
  browser,
}) => {
  test.setTimeout(120_000);

  const { auditor, db } = await seedArchiveFixture();
  const page = await browser.newPage();
  page.setDefaultTimeout(15_000);

  try {
    await signIn(page, db, auditor.id);
    await page.goto("/auditor/companies/e2e-archive-blocked");
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("heading", { name: "E2E Archive Blocked Company" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Archival blockers" })
    ).toBeVisible();
    await expect(
      page.getByText("An active posting still uses this company.")
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Archive company" })
    ).toHaveCount(0);
  } finally {
    await page.close();
    await db.close();
  }
});
