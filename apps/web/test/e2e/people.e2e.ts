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
    // The roster states its size; a filter announces changes later.
    await expect(page.getByText(/^\d+ students?$/u).first()).toBeVisible();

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
    await expect(dialog).toContainText("Create 1 account?");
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

    // The reason opens in the row, not in a dialog.
    const reason = page.getByRole("textbox", { name: "Reason" });
    await expect(reason).toBeVisible();
    const confirm = page.getByRole("button", { name: "Deactivate account" });
    await expect(confirm).toBeDisabled();
    await reason.fill("The adviser left the school.");
    await expect(confirm).toBeEnabled();

    await page.getByRole("button", { name: "Cancel" }).last().click();
    await expect(reason).toBeHidden();
  });

  test("the permission matrix shows the fixed vocabulary", async ({ page }) => {
    await page.goto("/admin/permissions");
    await expectShell(page);
    await expectHeading(page, "Permission matrix");
    const save = page.getByRole("button", { name: "Save changes" }).first();
    await expect(save).toBeDisabled();

    // The matrix holds one cell for every role, resource, and action.
    const cell = page.getByRole("checkbox", {
      name: "account read for Admin",
    });
    await expect(cell).toBeEnabled();
    await cell.click();
    await expect(save).toBeEnabled();
    await expect(page.getByText("No unsaved changes.")).toBeHidden();
  });
});
