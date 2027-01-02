import { gotoSettled, signInAsAdmin } from "./admin.fixture";
import { expect, test } from "./rate-limit.fixture";

test("admin follows the failed notices bell to the notices section", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await gotoSettled(page, "/admin/terms");
  await page.waitForLoadState("networkidle");

  const bell = page.getByRole("link", { name: /^Failed notices: \d+$/u });

  await expect(bell).toHaveAttribute("href", "/admin#failed-notices");
  await expect(bell).toBeVisible();
  await expect(bell).toHaveAccessibleName(/^Failed notices: 0$/u);
  await bell.click();
  await page.waitForURL("**/admin#failed-notices");
  await page.waitForLoadState("networkidle");

  const url = new URL(page.url());

  expect(url.pathname).toBe("/admin");
  expect(url.hash).toBe("#failed-notices");

  const section = page.locator("#failed-notices");

  await expect(section).toBeVisible();
  await expect(
    section.getByRole("heading", {
      name: "Failed notices 0 unread · 0 failed",
      exact: true,
    })
  ).toBeVisible();
  await expect(
    section.getByText("No failed notices", { exact: true })
  ).toBeVisible();
});

test("admin closes and reopens the mobile navigation at a small viewport", async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 390 });
  await signInAsAdmin(page);

  const openNavigation = page.getByRole("button", {
    name: "Open navigation",
    exact: true,
  });

  const dialog = page.getByRole("dialog", {
    name: "Admin navigation",
    exact: true,
  });

  const closeButton = dialog.getByRole("button", {
    name: "Close",
    exact: true,
  });

  await expect(openNavigation).toBeVisible();
  await openNavigation.click();
  await expect(dialog).toBeVisible();
  await expect(closeButton).toBeVisible();

  await closeButton.click();
  await expect(dialog).toBeHidden();
  await expect(openNavigation).toBeVisible();
  await expect(openNavigation).toBeEnabled();

  await openNavigation.click();
  await expect(dialog).toBeVisible();
  await expect(closeButton).toBeVisible();

  await closeButton.click();
  await expect(dialog).toBeHidden();
});

test("admin breadcrumb on terms shows the trail and Admin returns home", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await gotoSettled(page, "/admin/terms");
  await page.waitForLoadState("networkidle");

  const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
  const crumbs = breadcrumb.locator("ol > li");
  await expect(breadcrumb).toBeVisible();
  await expect(crumbs).toHaveCount(3);
  await expect(crumbs.first()).toBeVisible();
  await expect(crumbs.last()).toBeVisible();
  const texts = await crumbs.allTextContents();
  const labels = texts.map((text) => text.trim());

  expect(labels).toEqual(["Admin", "School setup", "Terms"]);
  await expect(crumbs.last()).toContainText("Terms");
  await expect(crumbs.last().locator("[aria-current='page']")).toHaveText(
    "Terms"
  );
  await expect(
    breadcrumb.getByRole("link", { name: "Terms", exact: true })
  ).toHaveCount(0);

  const adminCrumb = breadcrumb.getByRole("link", {
    name: "Admin",
    exact: true,
  });

  await expect(adminCrumb).toHaveAttribute("href", "/admin");
  await adminCrumb.click();
  await page.waitForURL("**/admin");
  await page.waitForLoadState("networkidle");

  expect(new URL(page.url()).pathname).toBe("/admin");
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true })
  ).toBeVisible();
});

test("admin breadcrumb on students shows the People trail with Students current", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await gotoSettled(page, "/admin/students");
  await page.waitForLoadState("networkidle");

  const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
  const crumbs = breadcrumb.locator("ol > li");
  await expect(breadcrumb).toBeVisible();
  await expect(crumbs).toHaveCount(3);
  await expect(crumbs.first()).toBeVisible();
  await expect(crumbs.last()).toBeVisible();
  const texts = await crumbs.allTextContents();
  const labels = texts.map((text) => text.trim());

  expect(labels).toEqual(["Admin", "People", "Students"]);
  await expect(crumbs.last()).toContainText("Students");
  await expect(crumbs.last().locator("[aria-current='page']")).toHaveText(
    "Students"
  );
  await expect(
    breadcrumb.getByRole("link", { name: "Students", exact: true })
  ).toHaveCount(0);
  await expect(
    breadcrumb.getByRole("link", { name: "Admin", exact: true })
  ).toHaveAttribute("href", "/admin");
});
