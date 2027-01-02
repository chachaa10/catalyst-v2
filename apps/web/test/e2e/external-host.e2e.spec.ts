import { fileURLToPath } from "node:url";

import { createPrismaClient } from "@catalyst-v2/db";

import { signInWithMfa } from "./admin.fixture";
import { AUTH_ROLE_USERS, seedAuthRolesFixture } from "./auth-roles.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expect, test } from "./rate-limit.fixture";

const url = guardE2eDatabase(e2eDatabaseUrl());

const hostUsers = AUTH_ROLE_USERS.flatMap((user) =>
  user.role === "student" || user.role === "auditor"
    ? [{ ...user, slug: `host-${user.slug}`, email: `host-${user.email}` }]
    : []
);

test.beforeAll(async () => {
  await seedAuthRolesFixture(url, hostUsers);
});

test("Student proposes an external host and Auditor verifies the business only", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);

  page.setDefaultTimeout(60_000);

  const db = createPrismaClient({ DATABASE_URL: url });
  const student = hostUsers.find((u) => u.role === "student");
  const auditor = hostUsers.find((u) => u.role === "auditor");

  if (!student || !auditor) {
    throw new Error("Missing users");
  }

  const user = await db.orm.public.User.where({
    slug: student.slug,
  }).firstOrThrow();

  if (user.institutionId === null) {
    throw new Error("Missing institution");
  }

  await db.orm.public.ExternalPlacementRequest.where({ studentId: user.id })
    .where((x) =>
      x.status.in([
        "draft",
        "submitted",
        "under_review",
        "needs_revision",
        "approved",
      ])
    )
    .updateAndCount({ status: "withdrawn" });

  const profile = await db.orm.public.StudentProfile.where({
    userId: user.id,
  }).first();

  if (profile === null) {
    await db.orm.public.StudentProfile.create({
      studentId: String(90_000_000n + (user.id % 9_999_999n)),
      userId: user.id,
    });
  }

  const suffix = crypto.randomUUID().slice(0, 8);
  const companyName = `Elm Design ${suffix}`;

  const proof = fileURLToPath(
    new URL("../registration-1.jpg", import.meta.url)
  );

  await signInWithMfa(page, { ...student, role: "student" });
  await page.evaluate(() => {
    localStorage.clear();
  });
  await page.goto("/student/external/new?step=1");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);
  await expect(page.getByText("Authorized company representative")).toHaveCount(
    0
  );
  await expect(page.getByLabel("Representative full name")).toHaveCount(0);

  await page.locator("#external-registered-name").fill(companyName);
  await page.locator("#external-industry").fill("Design");
  const phone = `0917${String(Number.parseInt(suffix.slice(0, 6), 16)).padStart(6, "0")}`;

  await page.locator("#external-address-line").fill(`11 Road ${suffix}`);
  await page.locator("#external-city").fill("Manila");
  await page
    .locator("#external-business-email")
    .fill(`elm-${suffix}@${suffix}.example.org`);
  await page.locator("#external-business-phone").fill(phone);
  await page.waitForFunction((name) => {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      const value = key === null ? null : localStorage.getItem(key);

      if (value !== null && value.includes(name)) {
        return true;
      }
    }

    return false;
  }, companyName);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.waitForURL(/step=2/u);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);

  await page.locator("#external-position-title").fill("Designer");
  await page.locator("#external-responsibilities").fill("Design");
  await page.locator("#external-work-location").fill("Manila");
  await page.locator("#external-schedule").fill("Weekdays");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.waitForURL(/step=3/u);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);

  await page.locator("#external-supervisor-name").fill("Ana Yu");
  await page.locator("#external-supervisor-position").fill("Director");
  await page.locator("#external-supervisor-email").fill("ana@example.org");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.waitForURL(/step=4/u);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);

  await page.locator("#external-evidence-version").fill("1");
  await page.locator("#external-proof-file").setInputFiles(proof);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.waitForURL(/step=5/u);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);

  const requestSlug = new URL(page.url()).searchParams.get("request");

  if (requestSlug === null || requestSlug.length === 0) {
    throw new Error("Missing request slug");
  }

  await page.locator("#business").setInputFiles(proof);
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page).toHaveURL(new RegExp(`external/${requestSlug}`, "u"));

  const reviewer = await browser.newPage();
  reviewer.setDefaultTimeout(60_000);
  await signInWithMfa(reviewer, { ...auditor, role: "auditor" });
  await reviewer.goto(
    new URL("/auditor/queue?view=unassigned", reviewer.url()).href
  );
  const row = reviewer.getByRole("article").filter({ hasText: requestSlug });
  await row.getByRole("button", { name: "Claim request" }).click();
  await expect(
    reviewer.getByText(`You claimed ${requestSlug}`, { exact: false })
  ).toBeVisible();
  await reviewer.getByRole("link", { name: "My reviews" }).click();
  await expect(row).toContainText("Under review");
  await row.getByRole("link", { name: "Review external host" }).click();
  await expect(reviewer.locator("#source")).toBeVisible();
  await reviewer.waitForLoadState("networkidle");
  await expect(reviewer.getByText("Authority evidence")).toHaveCount(0);
  await reviewer.locator("#source").fill("City registry 123");
  await reviewer.locator("#evidence").setInputFiles(proof);
  await reviewer.locator("#notes").fill("Checked the active business permit");
  const verifyHost = reviewer.getByRole("radio", { name: "Verify host" });
  await verifyHost.click();
  await expect(verifyHost).toBeChecked();
  await reviewer.locator("#confirm").click();
  await reviewer.getByRole("button", { name: "Record decision" }).click();
  await expect(reviewer).toHaveURL(/queue\?view=completed/u);
  await reviewer.close();

  await page.reload();
  await expect(page.getByText("Host verification history")).toBeVisible();
  await expect(
    page.getByText("Host verified. Adviser review is separate.")
  ).toBeVisible();

  const request = await db.orm.public.ExternalPlacementRequest.where({
    slug: requestSlug,
  })
    .include("company")
    .include("placement")
    .firstOrThrow();

  const representatives = await db.orm.public.CompanyRepresentative.where({
    companyId: request.companyId,
  })
    .aggregate((a) => ({ total: a.count() }))
    .then((r) => r.total);

  expect({
    companyReviewStatus: request.companyReviewStatus,
    companyStatus: request.company?.status,
    placement: request.placement,
    representatives,
    reviewedByAdviserId: request.reviewedByAdviserId,
    status: request.status,
  }).toStrictEqual({
    companyReviewStatus: "approved",
    companyStatus: "verified",
    placement: null,
    representatives: 0,
    reviewedByAdviserId: null,
    status: "submitted",
  });
  await db.close();
});
