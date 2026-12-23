import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  E2E_PROGRAM_CODE,
  E2E_PROGRAM_NAME,
  E2E_SECTION_CODE,
  E2E_TERM_CODE,
  E2E_TERM_NAME,
  gotoSettled,
  signInAsAdmin,
} from "./admin.fixture";

const NEW_SECTION_CODE = "BSCE3B";

const normalizedText = (text: string) => text.replaceAll(/\s+/gu, " ").trim();

const pickOption = async (
  page: Page,
  triggerName: string,
  optionName: string | RegExp,
  exact = false
) => {
  await page.getByLabel(triggerName, { exact: true }).click();
  await page.getByRole("option", { name: optionName, exact }).click();
};

const openNewSectionForm = async (page: Page) => {
  await gotoSettled(page, "/admin/sections");
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "New section", exact: true }).click();
  await page.waitForURL("**/admin/sections/new");
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("heading", { name: "New section", exact: true })
  ).toBeVisible();
};

const selectProgram = async (page: Page) => {
  await pickOption(page, "Program", E2E_PROGRAM_NAME);
  await expect(page.getByLabel("Program", { exact: true })).toContainText(
    E2E_PROGRAM_NAME
  );
};

test("new section form rejects a duplicate section letter", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await openNewSectionForm(page);
  await selectProgram(page);

  await expect(page.getByText(/Existing sections/u)).toBeVisible();
  await expect(page.getByText(E2E_SECTION_CODE, { exact: true })).toBeVisible();
  await expect(page.getByText(NEW_SECTION_CODE, { exact: true })).toBeVisible();

  await pickOption(page, "Section letter", "A", true);

  await expect(
    page.getByText(`${E2E_SECTION_CODE} already exists`)
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create section", exact: true })
  ).toBeDisabled();

  await pickOption(page, "Section letter", "B", true);

  await expect(
    page.getByText(`${E2E_SECTION_CODE} already exists`)
  ).toBeHidden();
  await expect(page.getByText(NEW_SECTION_CODE, { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create section", exact: true })
  ).toBeEnabled();
});

test("admin creates a section and assigns its OJT section course", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await openNewSectionForm(page);
  await selectProgram(page);

  await expect(page.getByText(NEW_SECTION_CODE, { exact: true })).toBeVisible();

  await page
    .getByRole("button", { name: "Create section", exact: true })
    .click();
  await page.waitForURL("**/admin/sections");
  await page.waitForLoadState("networkidle");

  await expect(
    page.getByRole("link", { name: NEW_SECTION_CODE, exact: true })
  ).toBeVisible();

  await page.getByRole("link", { name: NEW_SECTION_CODE, exact: true }).click();
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("heading", { name: NEW_SECTION_CODE, exact: true })
  ).toBeVisible();

  await gotoSettled(page, "/admin/section-courses");
  await page.waitForLoadState("networkidle");
  await page
    .getByRole("link", { name: "New section course", exact: true })
    .click();
  await page.waitForURL("**/admin/section-courses/new");
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("heading", { name: "New section course", exact: true })
  ).toBeVisible();

  await pickOption(page, "Program", E2E_PROGRAM_NAME);
  await pickOption(page, "Term", E2E_TERM_NAME);

  await page.getByLabel("Adviser", { exact: true }).click();
  const adviserOption = page.getByRole("option").first();
  await expect(adviserOption).toBeVisible();

  const adviserOptionText = normalizedText(
    (await adviserOption.textContent()) ?? ""
  );

  const adviserName = adviserOptionText.split(" (")[0] ?? adviserOptionText;

  expect(adviserName.length).toBeGreaterThan(0);

  await adviserOption.click();

  await page
    .getByRole("button", { name: "Create section course", exact: true })
    .click();
  await page.waitForURL(/\/admin\/section-courses\/[^/]+$/u);
  await page.waitForLoadState("networkidle");

  await expect(
    page.getByRole("heading", {
      name: `${E2E_PROGRAM_CODE} · ${E2E_TERM_CODE}`,
      exact: true,
    })
  ).toBeVisible();
  await expect(page.getByText(/On-the-Job Training \(OJT\)/u)).toBeVisible();
  await expect(
    page.getByText(/All current and future sections/u)
  ).toBeVisible();
  await expect(
    page.getByText(`Adviser ${adviserName}`, { exact: true })
  ).toBeVisible();
  await expect(page.getByLabel("Adviser", { exact: true })).toContainText(
    adviserOptionText
  );
});
