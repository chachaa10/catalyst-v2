import { expect, request, test } from "@playwright/test";

import { fixtures } from "./e2e.fixture";
import { adminCredentials, baseURL } from "./env";
import { expectHeading } from "./journeys";

const adviserEmail = "e2e.adviser@lcc.edu.ph";

const hasSerializedData = (value: unknown): value is { data: string } =>
  typeof value === "object" &&
  value !== null &&
  "data" in value &&
  typeof value.data === "string";

const signIn = async (email: string) => {
  const context = await request.newContext({ baseURL });

  const response = await context.post("/api/login", {
    data: { identifier: email, password: adminCredentials.password },
  });

  expect(response.ok(), `sign in as ${email}`).toBe(true);
  const state = await context.storageState();
  await context.dispose();

  return state;
};

const dayFromNow = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test.beforeEach(async ({ page }) => {
  const state = await signIn(adviserEmail);
  await page.context().clearCookies();
  await page.context().addCookies(state.cookies);
});

test.describe("the adviser workspace", () => {
  test("the dashboard shows the heading and the notice card", async ({
    page,
  }) => {
    await page.goto("/adviser");
    await expectHeading(page, "Adviser work");

    await expect(page.getByText("Notices", { exact: true })).toBeVisible();

    await expect(
      page.getByText("No notice yet. A decision on your record shows here.")
    ).toBeVisible();
  });

  test("the weekly report queue holds the signed week of Rico", async ({
    page,
  }) => {
    await page.goto("/adviser/war");
    await expectHeading(page, "Weekly report queue");

    await page.getByLabel("Search by student").fill("Rico");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/search=Rico/u);

    await expect(page.getByText("Rico Bautista")).toBeVisible();
    await expect(page.getByText("Week 1").first()).toBeVisible();
    await expect(
      page.getByText("In review", { exact: true }).first()
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Download the signed file" })
    ).toBeVisible();

    await expect(
      page.getByRole("link", { name: "Open the report" })
    ).toHaveCount(1);
  });

  test("the signed report shows the download first and records 480 minutes", async ({
    page,
  }) => {
    await page.goto("/adviser/war?search=Rico");
    await page.getByRole("link", { name: "Open the report" }).click();
    await expectHeading(page, "Review the signed report");

    const download = page.getByRole("link", {
      name: "Download the signed report",
    });

    await expect(download).toBeVisible();
    await expect(page.getByText("rico-week.pdf")).toBeVisible();

    const screenOrder = page.locator(
      'a[href^="/adviser/files/"], form[action="?/recordHours"]'
    );

    await expect(screenOrder.first()).toHaveAttribute(
      "href",
      /^\/adviser\/files\//u
    );

    const returnForm = page.locator('form[action="?/returnForCorrection"]');
    await returnForm.getByLabel("Return for correction").fill("Wrong");
    await returnForm.getByRole("button", { name: "Return the report" }).click();
    await expect(
      page.getByText(
        "Name the problem in 10 characters or more. The student reads it."
      )
    ).toBeVisible();

    await page.getByLabel("Hours").fill("8");
    await page.getByLabel("Minutes").fill("0");
    await page.getByRole("button", { name: "Record hours" }).click();
    await expect(
      page.getByText(
        "Hours recorded: 8 h 0 min. The student sees the new total."
      )
    ).toBeVisible();
    await expect(
      page.getByText(
        "The hours are already recorded for this week. A second decision is not allowed."
      )
    ).toBeVisible();
  });

  test("the folder check refuses a short reason and clears the seeded folder", async ({
    page,
  }) => {
    const { clearance } = fixtures();
    await page.goto(`/adviser/folders/${clearance.id}`);
    await expectHeading(page, "Initial folder check");

    await expect(
      page.getByText("Northwind Systems Inc.", { exact: true })
    ).toBeVisible();
    await expect(page.getByText("Catalyst posting")).toBeVisible();

    const returnForm = page.locator(
      'form[action="?/decide"]:has(input[value="returned"])'
    );

    await expect(returnForm.getByLabel("Return the full set")).toBeVisible();
    await returnForm.getByLabel("Return the full set").fill("No seal");
    await returnForm.getByRole("button", { name: "Return the folder" }).click();
    await expect(
      page.getByText("Name the item to correct in 10 characters or more.")
    ).toBeVisible();

    const clearForm = page.locator(
      'form[action="?/decide"]:has(input[value="cleared"])'
    );

    await clearForm.getByLabel("Start date").fill(dayFromNow(-14));
    await clearForm.getByLabel("End date").fill(dayFromNow(30));
    await clearForm.getByLabel("Company supervisor").fill("Rafael Dizon");

    await clearForm
      .getByRole("button", { name: "Review the clearance" })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Clear the student to start" })
      .click();
    await expect(
      page.getByText(
        "The student is cleared to start. An accepted offer alone never starts OJT."
      )
    ).toBeVisible();
    await expect(
      page.getByText(
        "The folder is cleared. The student can record the OJT weeks."
      )
    ).toBeVisible();

    await page.goto("/adviser/placements");
    await expectHeading(page, "Students and folders");
    await expect(page.getByText("Ana Liza Reyes")).toBeVisible();
    await expect(page.getByText("No folder waits")).toBeVisible();
  });

  test("the students list and the record of Rico show the recorded week", async ({
    page,
  }) => {
    await page.goto("/adviser/placements");
    await expectHeading(page, "Students and folders");
    await expect(page.getByText("Rico Bautista").first()).toBeVisible();
    await expect(
      page.getByText("Northwind Systems Inc.").first()
    ).toBeVisible();

    await expect(page.getByText("8 h of 10 h")).toBeVisible();

    await page.goto(`/adviser/placements/${fixtures().rico.placementId}`);
    await expectHeading(page, "Rico Bautista");
    await expect(page.getByText("Week 1")).toBeVisible();
    await expect(page.getByText("8 h recorded")).toBeVisible();
    await expect(
      page.getByText("Hours recorded", { exact: true })
    ).toBeVisible();
  });

  test("the announcements post, edit, and remove one notice", async ({
    page,
  }) => {
    await page.goto("/adviser/announcements");
    await expectHeading(page, "Announcements");
    await expect(page.getByText("No notice yet")).toBeVisible();

    const postForm = page.locator('form[action="?/post"]');
    await postForm
      .getByLabel("Section course")
      .selectOption(fixtures().sectionCourse.id);
    await postForm.getByLabel("Title").fill("Orientation reminder");
    await postForm
      .getByLabel("Notice")
      .fill("Bring the signed weekly reports on Friday, 2 pm.");
    await postForm.getByRole("button", { name: "Post the notice" }).click();
    await expect(
      page.getByText("The notice is on the board for the section course.")
    ).toBeVisible();
    await expect(page.getByText("Orientation reminder")).toBeVisible();

    const updateForm = page.locator('form[action="?/update"]');
    await updateForm
      .getByLabel("Title")
      .fill("The hours check moved to Monday");
    await updateForm.getByRole("button", { name: "Save the change" }).click();
    await expect(
      page.getByText("The notice is saved. Students read the new words.")
    ).toBeVisible();
    await expect(
      page.getByText("The hours check moved to Monday", { exact: true })
    ).toBeVisible();

    const removeForm = page.locator('form[action="?/remove"]');
    await removeForm
      .getByRole("textbox", { name: "Remove the notice" })
      .fill("The orientation moved to next week.");
    await removeForm.getByRole("button", { name: "Remove the notice" }).click();
    await expect(
      page.getByText(
        "The notice is removed for students. The row keeps its removal time and your reason."
      )
    ).toBeVisible();
    await expect(page.getByText("Removed", { exact: true })).toBeVisible();
    await expect(page.getByText("Students no longer see it.")).toBeVisible();
  });

  test("the program screen holds the hours target control", async ({
    page,
  }) => {
    await page.goto("/adviser/programs");
    await expectHeading(page, "Program hours target");

    const program = page
      .locator('div[data-slot="card"]')
      .filter({ hasText: "BS Computer Science" });

    await expect(program.getByText("Current target: 10 h")).toBeVisible();

    const target = program.getByLabel("Target hours");
    await expect(target).toHaveValue("10");
    await target.fill("10");
    await program.getByRole("button", { name: "Save the target" }).click();
    await expect(
      page.getByText(
        "The target is saved for the program. The change applies to the students who did not complete OJT."
      )
    ).toBeVisible();
  });

  test("the program target posts without JavaScript and reports an unchanged save", async ({
    page,
  }) => {
    await page.goto("/adviser/programs");
    await expectHeading(page, "Program hours target");

    const program = page
      .locator('div[data-slot="card"]')
      .filter({ hasText: "BS Computer Science" });

    const programId = await program
      .locator('input[name="programId"]')
      .first()
      .inputValue();

    const assignment = await program
      .locator('input[name="assignment"]')
      .first()
      .inputValue();

    expect(programId).not.toBe("");
    expect(assignment).not.toBe("");

    const response = await page.request.post(
      `${new URL(page.url()).origin}/adviser/programs?/save`,
      {
        form: { assignment, hours: "10", programId },
        headers: {
          accept: "application/json",
          origin: new URL(page.url()).origin,
        },
      }
    );

    expect(response.ok()).toBe(true);
    const body = await response.text();
    expect(body).toContain('"type":"success"');
    const parsed: unknown = JSON.parse(body);

    if (!hasSerializedData(parsed)) {
      throw new Error("The action reply holds no serialized data.");
    }

    const serialized: unknown = JSON.parse(parsed.data);

    if (!Array.isArray(serialized)) {
      throw new TypeError("The action reply holds no serialized result.");
    }

    expect(serialized[1]).toBe(false);
    expect(parsed.data).toContain("The target is saved for the program.");
  });

  test("the section courses screen holds the assigned section course", async ({
    page,
  }) => {
    await page.goto("/adviser/sections");
    await expectHeading(page, "Section courses");
    await expect(
      page.getByText(fixtures().section.code, { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(new RegExp(fixtures().term.code, "u"))
    ).toBeVisible();
  });

  test("the school forms screen holds the publish control", async ({
    page,
  }) => {
    await page.goto("/adviser/templates");
    await expectHeading(page, "School forms");
    await expect(
      page.getByRole("button", { name: "Publish the form" })
    ).toBeEnabled();
    await expect(
      page.getByRole("option", {
        name: new RegExp(fixtures().section.code, "u"),
      })
    ).toHaveCount(1);

    await expect(page.getByText("Current versions")).toBeVisible();
    await expect(
      page.getByText("Performance Evaluation Form (PEF)", { exact: true })
    ).toBeVisible();
    await expect(page.getByText("Version 1").first()).toBeVisible();
  });
});
