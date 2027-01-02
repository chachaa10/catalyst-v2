import { createPrismaClient } from "@catalyst-v2/db";

import {
  DEC_COMPANY_APPROVE_NAME,
  seedAdminDecisionsFixture,
} from "./admin-decisions.fixture";
import { gotoSettled, signInAsAdmin } from "./admin.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expect, test } from "./rate-limit.fixture";

const databaseUrl = guardE2eDatabase(e2eDatabaseUrl());

test.beforeAll(async () => {
  await seedAdminDecisionsFixture(databaseUrl);
});

test("Admin has no membership decision screen or actions", async ({ page }) => {
  await signInAsAdmin(page);
  await gotoSettled(page, "/admin");
  await page.waitForLoadState("networkidle");

  await expect(
    page.getByRole("link", { name: "Memberships", exact: true })
  ).toHaveCount(0);

  const retired = await Promise.all(
    ["/admin/memberships", "/admin/memberships/dec-mem-approve"].map(
      async (href) => {
        const response = await page.request.get(href, { maxRedirects: 0 });

        return { href, status: response.status() };
      }
    )
  );

  expect(retired).toStrictEqual([
    { href: "/admin/memberships", status: 404 },
    { href: "/admin/memberships/dec-mem-approve", status: 404 },
  ]);

  const submission = await page.request.post(
    "/admin/memberships/dec-mem-approve?/decide",
    {
      form: {
        decision: "approve",
        membershipId: "dec-mem-approve",
        reason: "",
      },
      headers: { origin: new URL(page.url()).origin },
      maxRedirects: 0,
    }
  );

  expect(submission.status()).toBe(404);

  const db = createPrismaClient({ DATABASE_URL: databaseUrl });

  try {
    const claim = await db.orm.public.EmployerClaim.where({
      slug: "dec-mem-approve",
    }).firstOrThrow();

    const company = await db.orm.public.Company.where({
      slug: "dec-comp-approve",
    }).firstOrThrow();

    expect({
      claimStatus: claim.status,
      companyName: company.registeredName,
      employerUserId: company.employerUserId,
    }).toStrictEqual({
      claimStatus: "pending",
      companyName: DEC_COMPANY_APPROVE_NAME,
      employerUserId: null,
    });
  } finally {
    await db.close();
  }
});
