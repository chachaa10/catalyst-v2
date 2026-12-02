/**
 * The output family: home, reports, archive, and data requests.
 * A data request decision is two steps: the form dialog closes and the confirm
 * dialog asks for the reason.
 */
import { expect, test } from "@playwright/test";

import { expectHeading, expectShell } from "./journeys";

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
      page.getByText("excludes individual student records", { exact: false })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Download CSV/u })
    ).toBeVisible();
  });

  test("the AI form sends a TanStack Form prompt through the chat transport", async ({
    page,
  }) => {
    let requestBody: unknown;
    await page.route("**/api/ai", async (route) => {
      requestBody = route.request().postDataJSON();
      await route.abort();
    });

    await page.goto("/ai");
    const prompt = page.getByRole("textbox", { name: "Message" });
    await prompt.fill("Explain the OJT workflow");
    await page.getByRole("button", { name: "Send message" }).click();

    await expect(page.getByText("Explain the OJT workflow")).toBeVisible();
    await expect(
      page.getByText("The assistant failed to answer.")
    ).toBeVisible();
    expect(requestBody).toMatchObject({
      messages: [expect.objectContaining({ role: "user" })],
    });
  });

  test("the archive shows the row count and offers no restore control", async ({
    page,
  }) => {
    await page.goto("/admin/archive");
    await expectShell(page);
    await expectHeading(page, "Archive");
    await expect(page.getByText("0 rows match.")).toBeVisible();
    await expect(page.getByRole("button", { name: /restore/iu })).toBeHidden();
  });

  test("a data request decision waits for the action taken and the reason", async ({
    page,
  }) => {
    await page.goto("/admin/data-requests");
    await expectShell(page);
    await expectHeading(page, "Data requests");
    await page
      .getByRole("button", { name: /Decide/u })
      .first()
      .click();

    const drawer = page.getByRole("dialog");
    await expect(drawer).toContainText("Decide the request");
    const action = drawer.getByLabel(/Action taken/u);
    const reason = drawer.getByLabel(/Reason/u);
    await expect(action).toBeVisible();
    await expect(reason).toBeVisible();

    // An empty decision shows the two field errors in place.
    await drawer.getByRole("button", { name: "Approve the request" }).click();
    await expect(drawer.locator('[role="alert"]').first()).toBeVisible();
    await expect(drawer).toBeVisible();

    await action.fill("Sent a copy of the record.");
    await reason.fill("The student asked for the record.");
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  });
});
