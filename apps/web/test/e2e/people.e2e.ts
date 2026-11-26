/**
 * The people family: students, staff accounts, and the permission matrix.
 * The student list hides the bulk action until a row is selected, and the
 * staff screen asks for a reason before it deactivates an account.
 */
import { expect, test } from "@playwright/test";

import { expectAnnouncement, expectHeading, expectShell } from "./journeys";

test.describe("people screens", () => {
  test("the student list reveals the bulk action and asks for confirmation", async ({
    page,
  }) => {
    await page.goto("/admin/students");
    await expectShell(page);
    await expectHeading(page, "Students");
    await expectAnnouncement(page, /^\d+ students match\.$/u);

    // The bulk action appears only after a row is selected.
    const create = page.getByRole("button", { name: "Create accounts" });
    await expect(create).toBeHidden();

    await page
      .getByRole("checkbox", { name: /^Select row /u })
      .first()
      .click();
    await expectAnnouncement(page, "1 selected.");
    await expect(create).toBeVisible();
    await expect(create).toBeEnabled();

    await create.click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Create 1 accounts?");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
  });

  test("the staff screen waits for a reason before it deactivates", async ({
    page,
  }) => {
    await page.goto("/admin/staff");
    await expectShell(page);
    await expectHeading(page, "Staff accounts");
    await expect(page.getByText("Elena Ramos").first()).toBeVisible();

    await page.getByRole("button", { name: "Deactivate" }).first().click();

    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Deactivate this account?");
    await expect(dialog.getByRole("status")).toHaveText(
      "Enter a reason to continue."
    );

    const confirm = dialog.getByRole("button", { name: "Deactivate account" });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("textbox").fill("The adviser left the school.");
    await expect(confirm).toBeEnabled();
    await expect(dialog.getByRole("status")).toBeHidden();

    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
  });

  test("the permission matrix shows the fixed vocabulary", async ({ page }) => {
    await page.goto("/admin/permissions");
    await expectShell(page);
    await expectHeading(page, "Permission matrix");
    await expect(
      page.getByRole("button", { name: "Save changes" })
    ).toBeEnabled();

    // The matrix holds one cell for every role, resource, and action.
    const cell = page.getByRole("checkbox", {
      name: "account read for Admin",
    });
    await expect(cell).toBeEnabled();
    await cell.click();
    await expect(page.locator('[role="status"]').first()).toHaveText(
      "account: read for Admin is off."
    );
  });
});
