/**
 * The Company Auditor workspace on the seeded review request.
 * The auditor claims the open request and records one decision.
 */
import { expect, test } from "@playwright/test";

import { fixtures } from "./fixtures";
import { expectHeading } from "./journeys";
import { actAs, auditorEmail } from "./session";

test.beforeEach(async ({ page }) => {
  await actAs(page, auditorEmail);
});

test.describe("the auditor workspace", () => {
  test("the dashboard shows the review queue", async ({ page }) => {
    await page.goto("/auditor");
    await expectHeading(page, "Company reviews");
  });

  test("the queue lists the open company registration request", async ({
    page,
  }) => {
    await page.goto("/auditor/queue");
    await expectHeading(page, "Review queue");

    await expect(page.getByText(fixtures().company.name).first()).toBeVisible();
    await expect(page.getByText(/Company registration/u).first()).toBeVisible();
  });

  test("the request is claimed, read, and approved", async ({ page }) => {
    await page.goto(`/auditor/queue/${fixtures().review.requestId}`);
    await expectHeading(page, "Review request");

    await expect(page.getByText(fixtures().company.name).first()).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Download|Open the file/iu }).first()
    ).toBeVisible();

    const claim = page.getByRole("button", { name: "Claim the request" });
    if (await claim.isVisible()) {
      await claim.click();
      await expect(page.getByText(/You hold the request/u)).toBeVisible();
    }

    await expect(page.getByRole("button", { name: "Approve" })).toBeVisible();
    const [response] = await Promise.all([
      page.waitForResponse((reply) => reply.url().includes("?/decide")),
      page.getByRole("button", { name: "Approve" }).click(),
    ]);
    expect(response.status(), "the decide action answers").toBeLessThan(400);

    await page.reload();
    await expect(page.getByRole("button", { name: "Approve" })).toBeHidden();
  });
});
