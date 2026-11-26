/**
 * The release actions on the Admin screens.
 * The two write tests post the action form without the client enhancement,
 * because the enhanced submit does not paint its banner in the preview.
 */
import { expect, test } from "@playwright/test";

import { baseURL } from "./env";
import { fixtures } from "./fixtures";
import { expectHeading } from "./journeys";

test.describe("the admin screens", () => {
  test("the OJT report filters by program and offers the CSV", async ({
    page,
  }) => {
    await page.goto("/admin/reports");
    await expectHeading(page, "OJT report");

    await expect(page.getByRole("link", { name: /CSV/iu })).toBeVisible();

    const program = page.locator("select").first();
    await expect(program).toBeVisible();
    await program.selectOption({ index: 1 });
    await page
      .getByRole("button", { name: /apply|filter|show/iu })
      .first()
      .click();

    await expectHeading(page, "OJT report");
  });

  test("the students roster lists the seeded students", async ({ page }) => {
    await page.goto("/admin/students");
    await expectHeading(page, "Students");

    await expect(page.getByText("20260001").first()).toBeVisible();
    await expect(page.getByText("20260006").first()).toBeVisible();
  });

  test("the company screen shows the seeded company record", async ({
    page,
  }) => {
    await page.goto(`/admin/companies/${fixtures().company.id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: fixtures().company.name })
    ).toBeVisible();
  });
});

test.describe("the admin release actions", () => {
  test("the daily job action reports what it ran", async ({ page }) => {
    const answer = await page.request.post("/admin?/runJobs", {
      form: {},
      headers: { origin: baseURL },
      maxRedirects: 0,
    });

    expect(answer.status()).toBe(200);
    expect(await answer.text()).toContain("Expired");
  });

  test("the handover action moves the placement", async ({ page }) => {
    const placementId = fixtures().litoPlacement.id;
    await page.goto(`/admin/placements/${placementId}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Placement"
    );

    const options = page.locator("#handover-adviser option");
    const count = await options.count();
    expect(count).toBeGreaterThan(2);
    const adviserId = await options.nth(2).getAttribute("value");
    expect(adviserId).toBeTruthy();

    const answer = await page.request.post(
      `/admin/placements/${placementId}?/reassign`,
      {
        form: {
          adviserId: adviserId ?? "",
          placementId,
          reason: "The adviser left the school.",
        },
        headers: { origin: baseURL },
        maxRedirects: 0,
      }
    );

    expect(answer.status()).toBe(200);
    expect(await answer.text()).toContain("Placement handed");
  });
});
