/**
 * The records family: placements and the audit trail.
 * Ending a placement needs a reason, so the dialog holds the disabled control.
 */
import { test } from "@playwright/test";

import { fixtures } from "./fixtures";
import {
  expectAnnouncement,
  expectHeading,
  expectReasonDialog,
  expectShell,
} from "./journeys";

test.describe("records screens", () => {
  test("the placement list announces its count and the placement screen asks for a reason", async ({
    page,
  }) => {
    await page.goto("/admin/placements");
    await expectShell(page);
    await expectHeading(page, "Placements");
    await expectAnnouncement(page, /^\d+ placements? match\.$/u);

    await page.goto(`/admin/placements/${fixtures().placement.id}`);
    await expectHeading(page, `Placement ${fixtures().placement.studentCode}`);

    await page.getByRole("button", { name: "End placement" }).click();
    await expectReasonDialog(page, "End the placement", "End placement");
  });

  test("the audit trail announces the row count", async ({ page }) => {
    await page.goto("/admin/audit");
    await expectShell(page);
    await expectHeading(page, "Audit trail");
    await expectAnnouncement(page, /^\d+ rows? match\.$/u);
  });
});
