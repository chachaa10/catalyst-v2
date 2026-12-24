import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";

import { signInWithMfa } from "./admin.fixture";
import { AUTH_ROLE_USERS, seedAuthRolesFixture } from "./auth-roles.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

const url = guardE2eDatabase(e2eDatabaseUrl());

test.beforeAll(async () => {
  await seedAuthRolesFixture(url);
});

for (const width of [390, 1280]) {
  test(`Auditor claims at ${width}px`, async ({ page }) => {
    const db = createPrismaClient({ DATABASE_URL: url });

    const applicant = await db.user.findFirstOrThrow({
      where: { role: "student", institutionId: { not: null } },
    });

    const reference = `Q-${width}`;
    await db.verificationRequest.create({
      data: {
        reference,
        applicantId: applicant.id,
        institutionId: BigInt(applicant.institutionId ?? 0),
        kind: "proposal",
        companyName: "Test host",
        organizationType: "Private",
        industry: "Tech",
        city: "City",
        province: "Province",
        missing: [],
        duplicates: [],
      },
    });
    await db.$disconnect();
    const auditor = AUTH_ROLE_USERS.find((u) => u.role === "auditor");

    if (!auditor) {
      throw new Error("Missing auditor");
    }

    await page.setViewportSize({ width, height: 844 });
    await signInWithMfa(page, { ...auditor, role: "auditor" });
    await page.getByRole("link", { name: "Verification queue" }).click();
    await page.getByRole("link", { name: "Unassigned" }).click();
    const row = page.getByRole("article").filter({ hasText: reference });
    await expect(row).toBeVisible();
    await expect(row).not.toContainText(applicant.email);
    await row.getByRole("button", { name: "Claim request" }).click();
    await expect(
      page.getByText(`You claimed ${reference}`, { exact: false })
    ).toBeVisible();
    await page.getByRole("link", { name: "My reviews" }).click();
    await expect(row).toContainText("Under review");
  });
}
