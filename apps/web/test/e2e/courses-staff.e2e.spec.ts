import type { Page } from "@playwright/test";

import { E2E_PROGRAM_NAME, gotoSettled, signInAsAdmin } from "./admin.fixture";
import { expect, test } from "./rate-limit.fixture";

const editButton = (page: Page) =>
  page.getByRole("button", { name: `Edit ${E2E_PROGRAM_NAME}`, exact: true });

const courseRow = (page: Page) =>
  page.getByRole("row").filter({ hasText: E2E_PROGRAM_NAME });

const openCourseEditor = async (page: Page) => {
  await gotoSettled(page, "/admin/courses");
  await page.waitForLoadState("networkidle");
  await expect(editButton(page)).toBeVisible();
  await editButton(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  return dialog;
};

test("course required hours save and read back through the edit dialog", async ({
  page,
}) => {
  await signInAsAdmin(page);
  const dialog = await openCourseEditor(page);

  const hours = dialog.getByRole("spinbutton", { name: "Required hours" });

  await expect(
    dialog.getByText("Required hours", { exact: true })
  ).toBeVisible();
  await expect(hours).toHaveValue("300");
  await expect(
    dialog.getByRole("button", { name: "Close", exact: true })
  ).toBeVisible();

  await hours.fill("301");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(
    courseRow(page).getByRole("cell", { name: "301", exact: true })
  ).toBeVisible();

  await editButton(page).click();
  await expect(dialog).toBeVisible();
  await expect(hours).toHaveValue("301");

  await hours.fill("300");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(
    courseRow(page).getByRole("cell", { name: "300", exact: true })
  ).toBeVisible();

  await editButton(page).click();
  await expect(dialog).toBeVisible();
  await hours.fill("999");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    courseRow(page).getByRole("cell", { name: "300", exact: true })
  ).toBeVisible();
});

test("course OJT start year saves and restores through the edit dialog", async ({
  page,
}) => {
  await signInAsAdmin(page);
  const dialog = await openCourseEditor(page);

  const startYear = dialog.getByRole("spinbutton", { name: "OJT start year" });

  await expect(
    dialog.getByText("OJT start year", { exact: true })
  ).toBeVisible();
  await expect(startYear).toHaveValue("3");

  await startYear.fill("4");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(
    courseRow(page).getByRole("cell", { name: "Year 4", exact: true })
  ).toBeVisible();

  await editButton(page).click();
  await expect(dialog).toBeVisible();
  await expect(startYear).toHaveValue("4");

  await startYear.fill("3");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(
    courseRow(page).getByRole("cell", { name: "Year 3", exact: true })
  ).toBeVisible();
});

test("staff invite queues an invitation without exposing a token", async ({
  page,
}) => {
  await signInAsAdmin(page);

  await gotoSettled(page, "/admin/staff/invite");
  await page.waitForLoadState("networkidle");

  await page
    .getByLabel("Release after, Philippine time (optional)")
    .fill("2099-01-01T10:00");
  await page.getByLabel("Name", { exact: true }).fill("Probe Invitee");
  await page
    .getByLabel("Email", { exact: true })
    .fill("probe.invitee.e2e@example.com");

  await page.getByRole("combobox", { name: "Role" }).click();
  await page.getByRole("option", { name: "Adviser", exact: true }).click();

  await page
    .getByRole("button", { name: "Create invitation", exact: true })
    .click();

  const created = page.locator("section", {
    has: page.getByRole("heading", { name: "Invitation created" }),
  });

  await expect(
    page.getByRole("heading", { name: "Invitation created" })
  ).toBeVisible();
  await expect(created).toContainText("Probe Invitee");
  await expect(created).toContainText("probe.invitee.e2e@example.com");
  await expect(created).toContainText("Adviser");

  await expect(created).not.toContainText(/[A-Za-z0-9_-]{43}/u);
  await expect(created).toContainText("queued for delivery");
  await page
    .getByLabel("Current invitation email")
    .fill("probe.invitee.e2e@example.com");
  await page
    .getByLabel("Corrected email (optional)")
    .fill("corrected.invitee.e2e@example.com");
  await page.getByRole("button", { name: "Replace invitation" }).click();
  await expect(
    page.getByText("Previous link revoked for probe.invitee.e2e@example.com.")
  ).toContainText("corrected.invitee.e2e@example.com");
  await gotoSettled(page, "/admin/staff");
  await page.waitForLoadState("networkidle");

  const staffSearch = page.getByLabel(
    "Search by name, email, role, or state (optional)",
    { exact: true }
  );

  await staffSearch.fill("corrected.invitee.e2e@example.com");
  await staffSearch.press("Enter");
  await page.waitForURL(
    (url) =>
      url.searchParams.get("search") === "corrected.invitee.e2e@example.com"
  );
  await page.waitForLoadState("networkidle");

  const inviteeRow = page
    .getByRole("row")
    .filter({ hasText: "corrected.invitee.e2e@example.com" });

  await expect(inviteeRow).toBeVisible();
  await expect(inviteeRow).toContainText("Probe Invitee");
  await expect(inviteeRow).toContainText("Adviser");
  await expect(inviteeRow).toContainText("Invited");
});
