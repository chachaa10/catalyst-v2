/**
 * The Employer workspace, route by route, on the seeded rows.
 * The employer acts on Marco's application and the own company only.
 */
import { expect, test } from "@playwright/test";

import { fixtures } from "./fixtures";
import { expectHeading } from "./journeys";
import { actAs, employerEmail } from "./session";

test.beforeEach(async ({ page }) => {
  await actAs(page, employerEmail);
});

test.describe("the employer workspace", () => {
  test("the dashboard shows the company state", async ({ page }) => {
    await page.goto("/employer");
    await expectHeading(page, "Employer workspace");
  });

  test("the company screen shows the two checks and the access card", async ({
    page,
  }) => {
    await page.goto("/employer/company");
    await expectHeading(page, "Company record");

    await expect(page.getByText(/Company:/u).first()).toBeVisible();
    await expect(page.getByText(/Your access:/u).first()).toBeVisible();
    await expect(page.getByText(/Your company access/u).first()).toBeVisible();
  });

  test("the postings screen lists the published posting and creates one", async ({
    page,
  }) => {
    await page.goto("/employer/postings");
    await expectHeading(page, "Postings");

    await expect(page.getByText("IT Support Intern").first()).toBeVisible();

    await page.getByLabel("Program").selectOption({ index: 1 });
    await page.getByLabel("Title").fill("Data encoder intern");
    await page
      .getByLabel("Description")
      .fill("Encode the supplier records and check the weekly totals.");
    await page.getByLabel("Place").fill("Quezon City");
    await page.getByLabel("Slots").fill("2");
    await page.getByLabel("Starts").fill("2026-12-01");
    await page.getByLabel("Ends").fill("2027-03-01");
    await page.getByLabel("Application deadline").fill("2026-11-30");
    await page.getByRole("button", { name: "Create the draft" }).click();

    await expectHeading(page, "Data encoder intern");
  });

  test("the application queue opens Marco and saves a state", async ({
    page,
  }) => {
    await page.goto("/employer/applications");
    await expectHeading(page, "Application queue");

    await expect(page.getByText("Marco Diaz").first()).toBeVisible();
    // The Openings destination also starts with "Open", so name the row link.
    await page.getByRole("link", { name: "Open", exact: true }).first().click();
    await expectHeading(page, "Marco Diaz");

    await page.locator("#review-status").selectOption("shortlisted");
    await page.getByRole("button", { name: "Save the state" }).click();

    await expect(page.getByText(/shortlisted/iu).first()).toBeVisible();
  });

  test("the hosted students list holds the seeded placements", async ({
    page,
  }) => {
    await page.goto("/employer/placements");
    await expectHeading(page, "Hosted students");

    await expect(
      page.getByText(/Maria Clara|Rico Bautista/u).first()
    ).toBeVisible();
  });

  test("the company screen carries the seeded company name", async ({
    page,
  }) => {
    await page.goto("/employer/company");
    await expectHeading(page, "Company record");
    await expect(page.getByText(fixtures().company.name).first()).toBeVisible();
  });
});
