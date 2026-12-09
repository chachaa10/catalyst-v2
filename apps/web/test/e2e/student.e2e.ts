import { fixtures } from "./e2e.fixture";
import { expectHeading } from "./journeys";
import { actAs, studentEmail } from "./session";
import { expect, test } from "./test";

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

    await expect(
      page.getByText("Your WAR for week 3 was recorded").first()
    ).toBeVisible();
  });

  test("the account menu reaches data requests and sign out", async ({
    page,
  }) => {
    await page.goto("/student");

    await page.getByRole("button", { name: "Account menu" }).click();

    await expect(
      page.getByRole("menuitem", { name: "Data requests" })
    ).toBeVisible();
    await expect(
      page.getByRole("menuitem", { name: "Privacy statement" })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

    await page.keyboard.press("Escape");

    await expect(
      page.getByRole("menuitem", { name: "Data requests" })
    ).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Account menu" })
    ).toBeFocused();
  });

  test("the mobile width shows the bottom bar and section tabs", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/student/war");

    const studentNav = page.getByRole("navigation", { name: "Student" });

    await expect(
      studentNav.getByRole("link", { name: "Find a company" })
    ).toBeVisible();
    await expect(
      studentNav.getByRole("link", { name: "My OJT" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Weekly reports" })
    ).toBeVisible();
  });

  test("the journal keeps a note and deletes it", async ({ page }) => {
    await page.goto("/student/journal");
    await expectHeading(page, "Private journal");

    await page
      .getByLabel("What did you do?")
      .fill("The supervisor signed the printed report today.");
    await page.getByRole("button", { name: "Save the note" }).click();

    await expect(
      page.getByRole("button", { name: "Save the change" }).first()
    ).toBeVisible();
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: "Delete the note" }).first().click();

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

    const link = page.getByRole("link", { name: "IT Support Intern" }).first();
    await expect(link).toBeVisible();
    await link.click();
    await page.getByRole("link", { name: "Open full posting" }).click();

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

  test("the application search works without JavaScript", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const plain = await context.newPage();

    try {
      await actAs(plain, studentEmail);
      await plain.goto("/student/applications");
      await expectHeading(plain, "My applications", { hydrated: false });

      await plain.getByRole("searchbox", { name: "Search" }).fill("IT Support");
      await plain.getByRole("button", { name: "Search" }).click();
      await expect(plain).toHaveURL(
        (url) => url.searchParams.get("search") === "IT Support"
      );
      await expect(
        plain.getByText("IT Support Intern", { exact: true })
      ).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
