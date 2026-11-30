/**
 * The records family: placements and the audit trail.
 * Ending a placement needs a reason, so the dialog holds the disabled control.
 */
import { expect, test } from "@playwright/test";

import { fixtures } from "./fixtures";
import { expectHeading, expectShell } from "./journeys";

test.describe("records screens", () => {
  test("the placement list shows its count and the placement screen asks for a reason", async ({
    page,
  }) => {
    await page.goto("/admin/placements");
    await expectShell(page);
    await expectHeading(page, "Placements");
    await expect(page.getByText(/^\d+ placements?(?: found)?$/u)).toBeVisible();

    await page.goto(`/admin/placements/${fixtures().placement.id}`);
    await expectHeading(page, `Placement ${fixtures().placement.studentCode}`);

    // Ending is a card form now: the reason sits beside the record.
    await expect(
      page.getByRole("heading", { name: "End the placement" })
    ).toBeVisible();
    const reason = page.locator("#end-reason");
    await expect(reason).toBeVisible();
    // An empty submit reports the error beside the field, with no dialog.
    await page.getByRole("button", { name: "End placement" }).click();
    await expect(reason).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await reason.fill("The student completed the required hours.");
  });

  test("the audit trail announces the row count", async ({ page }) => {
    await page.goto("/admin/audit");
    await expectShell(page);
    await expectHeading(page, "Audit trail");
    await expect(page.getByText(/^\d+ rows? match(?:es)?\.$/u)).toBeVisible();
  });
});
