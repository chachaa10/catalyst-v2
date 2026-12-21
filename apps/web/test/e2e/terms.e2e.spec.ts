import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  E2E_TERM_CODE,
  E2E_TERM_NAME,
  gotoSettled,
  signInAsAdmin,
} from "./admin.fixture";

const CREATED_TERM_NAME = "2031-2032 A.Y. First Semester";
const CREATED_TERM_CODE = "2031-2032-1st";
const SECOND_TERM_NAME = "2031-2032 A.Y. Second Semester";
const SECOND_TERM_CODE = "2031-2032-2nd";

const chooseOption = async (
  page: Page,
  triggerName: string,
  optionName: string
) => {
  await page.getByRole("combobox", { name: triggerName, exact: true }).click();
  await page.getByRole("option", { name: optionName, exact: true }).click();
};

test.describe("terms", () => {
  test.describe.configure({ mode: "serial" });

  test("creates a term with a generated name and code", async ({ page }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/terms");
    await page.waitForLoadState("networkidle");

    await page.getByRole("link", { name: "New term", exact: true }).click();
    await page.waitForURL("**/admin/terms/new");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByText("Generated term name", { exact: true })
    ).toBeVisible();
    await expect(page.getByLabel("Name", { exact: true })).toHaveCount(0);
    await expect(page.getByLabel("Code", { exact: true })).toHaveCount(0);

    await page.getByLabel("Start date", { exact: true }).fill("2031-08-17");
    await page.getByLabel("End date", { exact: true }).fill("2031-12-18");
    await chooseOption(page, "Semester", "First Semester");

    await expect(
      page.getByText(CREATED_TERM_NAME, { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(CREATED_TERM_CODE, { exact: true })
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Create term", exact: true })
      .click();
    await page.waitForURL("**/admin/terms");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByText(CREATED_TERM_NAME, { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(CREATED_TERM_CODE, { exact: true })
    ).toBeVisible();
    await expect(page.getByText("Term created", { exact: true })).toBeVisible();
    await expect(page.getByText(/Semester: First$/u)).toBeVisible();

    const termSearch = page.getByLabel("Search terms (optional)", {
      exact: true,
    });

    await termSearch.fill("2031-2032-1st");
    await termSearch.press("Enter");
    await page.waitForURL(/search=2031-2032-1st/u);
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByText(CREATED_TERM_NAME, { exact: true })
    ).toBeVisible();
    await expect(page.getByText(E2E_TERM_NAME, { exact: true })).toHaveCount(0);
    await expect(page.getByText(E2E_TERM_CODE, { exact: true })).toHaveCount(0);
  });

  test("regenerates the term name when the semester changes", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/terms");
    await page.waitForLoadState("networkidle");

    await page
      .getByRole("link", { name: CREATED_TERM_NAME, exact: true })
      .click();
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: CREATED_TERM_NAME, exact: true })
    ).toBeVisible();

    await chooseOption(page, "Semester", "Second Semester");

    await expect(
      page.getByText(SECOND_TERM_NAME, { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(`· ${SECOND_TERM_CODE}`, { exact: true })
    ).toBeVisible();

    await page.getByRole("button", { name: "Save term", exact: true }).click();
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: SECOND_TERM_NAME, exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(`Name: ${CREATED_TERM_NAME} → ${SECOND_TERM_NAME}`, {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByText(/Code: 2031-2032-1st → 2031-2032-2nd/u)
    ).toBeVisible();

    await chooseOption(page, "Semester", "First Semester");

    await expect(
      page.getByText(CREATED_TERM_NAME, { exact: true }).first()
    ).toBeVisible();

    await page.getByRole("button", { name: "Save term", exact: true }).click();
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: CREATED_TERM_NAME, exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(`Name: ${SECOND_TERM_NAME} → ${CREATED_TERM_NAME}`, {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByText(/Code: 2031-2032-2nd → 2031-2032-1st/u)
    ).toBeVisible();
  });

  test("shows complete friendly guidance on an empty submit", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/terms/new");
    await page.waitForLoadState("networkidle");

    await page
      .getByRole("button", { name: "Create term", exact: true })
      .click();

    await expect(
      page.getByText("Enter a start date. Enter an end date.", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByText("Enter a start date.", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Enter an end date.", { exact: true })
    ).toBeVisible();

    const bodyText = await page.locator("body").textContent();
    expect(bodyText).not.toContain("length of at least 1");
    expect(bodyText).not.toContain('["endsAt"]');
    expect(bodyText).not.toContain("Expected a value");
  });

  test("shows a friendly semester message for an invalid semester", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/terms/new");
    await page.waitForLoadState("networkidle");

    await page.getByLabel("Start date", { exact: true }).fill("2031-08-17");
    await page.getByLabel("End date", { exact: true }).fill("2031-12-18");

    await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>(
        'input[name="semester"]'
      );

      if (input) {
        input.value = "Blanditiis molestiae";
      }
    });

    await expect(page.getByText(/undefined/u)).toHaveCount(0);

    await page
      .getByRole("button", { name: "Create term", exact: true })
      .click();

    await expect(
      page.getByText(
        "Choose a semester: First Semester, Second Semester, or Mid Year.",
        { exact: true }
      )
    ).toHaveCount(2);

    const bodyText = await page.locator("body").textContent();
    expect(bodyText).not.toContain("Blanditiis molestiae");
    expect(bodyText).not.toContain("undefined");
  });

  test("blocks creating a term shorter than three months until the end date is fixed", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/terms/new");
    await page.waitForLoadState("networkidle");

    await page.getByLabel("Start date", { exact: true }).fill("2041-08-17");
    await page.getByLabel("End date", { exact: true }).fill("2041-10-17");

    await expect(
      page.getByText(
        "End date must be at least 3 months after the start date.",
        {
          exact: true,
        }
      )
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Create term", exact: true })
    ).toBeDisabled();

    await page.getByLabel("End date", { exact: true }).fill("2041-11-17");

    await expect(
      page.getByText(
        "End date must be at least 3 months after the start date.",
        {
          exact: true,
        }
      )
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Create term", exact: true })
    ).toBeEnabled();
  });
});
