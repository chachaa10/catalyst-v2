/**
 * The output family: home, reports, archive, and data requests.
 * A data request decision is two steps: the form dialog closes and the confirm
 * dialog asks for the reason.
 */
import { expect, test } from "@playwright/test";

import { expectAnnouncement, expectHeading, expectShell } from "./journeys";

test.describe("output screens", () => {
  test("the home hides the resend control when no notice failed", async ({
    page,
  }) => {
    await page.goto("/admin");
    await expectShell(page);
    await expectHeading(page, "Home");
    await expect(page.getByText("No failed notice.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Resend" })).toBeHidden();
  });

  test("the OJT report shows totals and offers the CSV", async ({ page }) => {
    await page.goto("/admin/reports");
    await expectShell(page);
    await expectHeading(page, "OJT report");

    // The screen says what it does not hold, and the export is one link.
    await expect(
      page.getByText("This report holds no student row", { exact: false })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Download the CSV" })
    ).toBeVisible();
  });

  test("the archive announces the row count and offers no restore control", async ({
    page,
  }) => {
    await page.goto("/admin/archive");
    await expectShell(page);
    await expectHeading(page, "Archive");
    await expectAnnouncement(page, "0 rows match.");
    await expect(page.getByRole("button", { name: /restore/iu })).toBeHidden();
  });

  test("a data request decision waits for the action taken and the reason", async ({
    page,
  }) => {
    await page.goto("/admin/data-requests");
    await expectShell(page);
    await expectHeading(page, "Data requests");
    await expectAnnouncement(page, "");

    await page.getByRole("button", { name: "Approve" }).first().click();

    const form = page.getByRole("dialog");
    await expect(form).toContainText("Approve the request");
    const next = form.getByRole("button", { name: "Approve" });
    await expect(next).toBeDisabled();

    await form.getByRole("textbox").fill("Sent a copy of the record.");
    await expect(next).toBeEnabled();
    await next.click();

    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("Approve this request?");
    await expect(confirm.getByRole("status")).toHaveText(
      "Enter a reason to continue."
    );
    await expect(
      confirm.getByRole("button", { name: "Approve" })
    ).toBeDisabled();
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
  });
});
