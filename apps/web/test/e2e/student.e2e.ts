/**
 * The Student workspace, route by route, on the seeded rows.
 * Maria holds one draft week, one signed week, and one recorded week.
 */
import { expect, test } from "@playwright/test";

import { fixtures } from "./fixtures";
import { expectHeading } from "./journeys";
import { actAs, studentEmail } from "./session";

test.beforeEach(async ({ page }) => {
  await actAs(page, studentEmail);
});

test.describe("the student workspace", () => {
  test("the dashboard shows the placement and the next step", async ({
    page,
  }) => {
    await page.goto("/student");
    await expectHeading(page, "Your OJT record");
    await expect(page.getByText(fixtures().company.name).first()).toBeVisible();
    // The in-app notice card reads the delivered row.
    await expect(
      page.getByText("Your WAR for week 3 was recorded").first()
    ).toBeVisible();
  });

  test("the journal keeps a note and deletes it", async ({ page }) => {
    await page.goto("/student/journal");
    await expectHeading(page, "Private journal");

    await page
      .getByLabel("What did you do?")
      .fill("The supervisor signed the printed report today.");
    await page.getByRole("button", { name: "Save the note" }).click();

    // The note lands in an editable field, so its text is a value.
    await expect(
      page.getByRole("button", { name: "Save the change" })
    ).toBeVisible();

    await page.getByRole("button", { name: "Delete the note" }).click();

    await expect(page.getByText("No note yet")).toBeVisible();
  });

  test("the weekly report list holds the three seeded weeks", async ({
    page,
  }) => {
    await page.goto("/student/war");
    await expectHeading(page, "Weekly reports");

    await expect(page.getByText("Week 1").first()).toBeVisible();
    await expect(page.getByText("Week 3").first()).toBeVisible();
    await expect(page.getByText("Draft", { exact: true })).toBeVisible();
  });

  test("the draft week opens with its saved day", async ({ page }) => {
    await page.goto(`/student/war/${fixtures().war.draftReportId}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await expect(page.getByText("Weekly total: 4 h")).toBeVisible();
    await expect(page.getByLabel("Accomplishments").first()).toHaveValue(
      "Set up the work laptop and the account access."
    );
  });

  test("the print route renders the form for the supervisor", async ({
    page,
  }) => {
    await page.goto(`/student/war/${fixtures().war.draftReportId}/print`);

    await expect(
      page.getByText(/Weekly Accomplishment Report/iu)
    ).toBeVisible();
    await expect(page.getByText(/supervisor/iu).first()).toBeVisible();
  });

  test("the records screen states the recorded hours and the PEF gate", async ({
    page,
  }) => {
    await page.goto("/student/records");
    await expectHeading(page, "Finish OJT");

    await expect(
      page.getByText("Recorded 10 h. Program target 10 h.").first()
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Download the PEF" })
    ).toBeVisible();
  });

  test("the placement screen shows the company and the folder state", async ({
    page,
  }) => {
    await page.goto("/student/placement");
    await expectHeading(page, "Initial folder");

    await expect(page.getByText(fixtures().company.name).first()).toBeVisible();
  });

  test("the applications list opens one application", async ({ page }) => {
    await page.goto("/student/applications");
    await expectHeading(page, "My applications");

    const link = page
      .getByRole("link", { name: /view|open|IT Support/iu })
      .first();
    await expect(link).toBeVisible();
    await link.click();

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("the postings list opens one posting", async ({ page }) => {
    await page.goto("/student/postings");
    await expectHeading(page, "Find a company");

    const link = page.getByRole("link", { name: "Open the posting" }).first();
    await expect(link).toBeVisible();
    await link.click();

    await expect(
      page.getByRole("heading", { level: 1, name: "IT Support Intern" })
    ).toBeVisible();
  });

  test("the forms screen and the data requests screen answer", async ({
    page,
  }) => {
    await page.goto("/student/templates");
    await expectHeading(page, "Forms and instructions");

    await page.goto("/student/data-requests");
    await expectHeading(page, "Data requests");
  });
});
