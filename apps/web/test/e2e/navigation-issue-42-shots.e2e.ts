/**
 * The before and after images for ticket #42.
 *
 * Set NAV_SHOTS=1 to write the images. Set NAV_SHOTS_DIR to choose the folder
 * and NAV_SHOTS_PREFIX to name the run. The runner is the same for the build
 * before this ticket and the build after it, so one pair holds one journey.
 *
 * The folder stays out of Git.
 */
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { adminCredentials, repositoryRoot } from "./env";
import { actAs, studentEmail } from "./session";

const shotsDir =
  process.env["NAV_SHOTS_DIR"] ??
  path.join(repositoryRoot, "tmp", "issue-42-evidence");

const shotsPrefix = process.env["NAV_SHOTS_PREFIX"] ?? "state";

const desktop = { height: 900, width: 1280 };
const phone = { height: 720, width: 320 };

const shot = async (page: Page, name: string): Promise<void> => {
  await page.screenshot({
    fullPage: true,
    path: path.join(shotsDir, `${shotsPrefix}-${name}.png`),
  });
};

test.describe("the role navigation for the pull request", () => {
  test.skip(
    !process.env["NAV_SHOTS"],
    "Set NAV_SHOTS=1 to write the screenshots."
  );

  test("the student Home on a desktop screen", async ({ page }) => {
    await page.setViewportSize(desktop);
    await actAs(page, studentEmail);
    await page.goto("/student");
    await expect(
      page.getByRole("heading", { level: 1, name: "Your OJT record" })
    ).toBeVisible();
    await shot(page, "student-home-desktop");
  });

  test("the student Home on a phone", async ({ page }) => {
    await page.setViewportSize(phone);
    await actAs(page, studentEmail);
    await page.goto("/student");
    await expect(
      page.getByRole("heading", { level: 1, name: "Your OJT record" })
    ).toBeVisible();
    await shot(page, "student-home-phone");
  });

  test("the student navigation drawer on a phone", async ({ page }) => {
    await page.setViewportSize(phone);
    await actAs(page, studentEmail);
    await page.goto("/student");
    await page.getByRole("button", { name: "Open navigation" }).click();
    // The drawer names its close control the same way in both builds.
    await expect(
      page.getByRole("button", { name: "Close", exact: true })
    ).toBeVisible();
    await shot(page, "student-drawer-phone");
  });

  test("the admin Home on a desktop screen", async ({ page }) => {
    await page.setViewportSize(desktop);
    await actAs(page, adminCredentials.email);
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { level: 1, name: "Home" })
    ).toBeVisible();
    await shot(page, "admin-home-desktop");
  });

  test("the admin Home on a phone", async ({ page }) => {
    await page.setViewportSize(phone);
    await actAs(page, adminCredentials.email);
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { level: 1, name: "Home" })
    ).toBeVisible();
    await shot(page, "admin-home-phone");
  });

  test("the admin navigation sheet on a phone", async ({ page }) => {
    await page.setViewportSize(phone);
    await actAs(page, adminCredentials.email);
    await page.goto("/admin");
    await page.getByRole("button", { name: "Open navigation" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    // The slide-in moves the sheet. Wait for the settled frame before the shot.
    await expect
      .poll(() => sheet.evaluate((node) => getComputedStyle(node).opacity))
      .toBe("1");
    await shot(page, "admin-sheet-phone");
  });
});
