import type { Page } from "@playwright/test";

import {
  E2E_PROGRAM_CODE,
  E2E_PROGRAM_NAME,
  E2E_SECTION_CODE,
  gotoSettled,
  signInAsAdmin,
} from "./admin.fixture";
import { expect, test } from "./rate-limit.fixture";

const STUDENT_ID = "99331001";
const STUDENT_EMAIL = "probe.e2e.student@example.com";

const SEARCH_LABEL =
  "Search by name, student ID, email, program, or section (optional)";

const searchForStudent = async (page: Page) => {
  await gotoSettled(page, "/admin/students");
  await page.waitForLoadState("networkidle");
  const search = page.getByLabel(SEARCH_LABEL, { exact: true });
  await search.fill(STUDENT_ID);
  await search.press("Enter");
  await page.waitForLoadState("networkidle");
};

const openNewStudentForm = async (page: Page) => {
  await gotoSettled(page, "/admin/students");
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "New student", exact: true }).click();
  await page.waitForLoadState("networkidle");
};

const fillStudentForm = async (
  page: Page,
  input: { email: string; surname: string }
) => {
  await page.getByLabel("Student ID", { exact: true }).fill(STUDENT_ID);
  await page.getByLabel("First name", { exact: true }).fill("Probe");
  await page.getByLabel("Surname", { exact: true }).fill(input.surname);
  await page.getByLabel("Email", { exact: true }).fill(input.email);
  await page.getByLabel(/Middle name \(optional\)/u).fill("");
  await page.getByLabel(/Extension name \(optional\)/u).fill("");
  await expect(page.getByLabel(/Middle name \(optional\)/u)).toHaveValue("");
  await expect(page.getByLabel(/Extension name \(optional\)/u)).toHaveValue("");

  await expect(page.getByLabel("Program", { exact: true })).toBeDisabled();
  await expect(
    page.getByLabel("Section course", { exact: true })
  ).toBeDisabled();

  await page.getByLabel("Year level", { exact: true }).click();
  await page.getByRole("option", { name: "Year 3", exact: true }).click();

  await page.getByLabel("Program", { exact: true }).click();
  const programOptions = page.getByRole("listbox").getByRole("option");
  await expect(programOptions).toHaveCount(1);
  await expect(programOptions.first()).toContainText(E2E_PROGRAM_CODE);
  await expect(programOptions.first()).toContainText(E2E_PROGRAM_NAME);
  await page
    .getByRole("option", { name: new RegExp(E2E_PROGRAM_CODE, "u") })
    .click();

  await page.getByLabel("Section course", { exact: true }).click();
  const sectionOptions = page.getByRole("listbox").getByRole("option");
  await expect(sectionOptions.first()).toBeVisible();
  await expect(
    page
      .getByRole("option", { name: new RegExp(E2E_SECTION_CODE, "u") })
      .first()
  ).toBeVisible();
  const sectionOptionTexts = await sectionOptions.allTextContents();
  expect(sectionOptionTexts.length).toBeGreaterThan(0);
  expect(
    sectionOptionTexts.some((text) => text.includes(E2E_SECTION_CODE))
  ).toBe(true);
  expect(
    sectionOptionTexts.every((text) => text.includes(E2E_PROGRAM_CODE))
  ).toBe(true);
  await page
    .getByRole("option", { name: new RegExp(E2E_SECTION_CODE, "u") })
    .first()
    .click();
};

test("admin creates a student through the year program section cascade", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await openNewStudentForm(page);

  await expect(page.locator("label[for='middleName']")).toContainText(
    "Middle name (optional)"
  );
  await expect(page.locator("label[for='extensionName']")).toContainText(
    "Extension name (optional)"
  );
  await expect(page.getByLabel("Source", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Reason", { exact: true })).toHaveCount(0);

  await fillStudentForm(page, {
    email: STUDENT_EMAIL,
    surname: "E2EStudent",
  });

  await page.getByRole("button", { name: "Save student", exact: true }).click();
  await page.waitForURL("**/admin/students");
  await page.waitForLoadState("networkidle");

  await searchForStudent(page);

  const row = page.getByRole("row", { name: /Probe E2EStudent/u });
  await expect(row).toBeVisible();
  await expect(row).toContainText(STUDENT_ID);
  await expect(row).toContainText("Probe E2EStudent");
  await expect(row).toContainText(STUDENT_EMAIL);
});

test("admin edits a student with prefilled academic selections", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await searchForStudent(page);

  const row = page.getByRole("row", { name: /Probe E2EStudent/u });
  await expect(row).toBeVisible();
  await row
    .getByRole("link", { name: "Edit Probe E2EStudent", exact: true })
    .click();
  await page.waitForLoadState("networkidle");

  await expect(page.getByLabel("Year level", { exact: true })).toContainText(
    "Year 3"
  );
  await expect(page.getByLabel("Program", { exact: true })).toContainText(
    `${E2E_PROGRAM_CODE} — ${E2E_PROGRAM_NAME}`
  );
  await expect(
    page.getByLabel("Section course", { exact: true })
  ).toContainText(E2E_SECTION_CODE);
  await expect(page.getByLabel("Surname", { exact: true })).toHaveValue(
    "E2EStudent"
  );
  await expect(page.getByLabel("Source", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Reason", { exact: true })).toBeVisible();

  await page.getByLabel("Surname", { exact: true }).fill("E2EStudentEdited");
  await page
    .getByLabel("Source", { exact: true })
    .fill("Official school enrollment record");
  await page
    .getByLabel("Reason", { exact: true })
    .fill("Corrected student surname from the official record");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.waitForURL("**/admin/students");
  await page.waitForLoadState("networkidle");

  await expect(page.locator("body")).toContainText(
    "Surname: E2EStudent → E2EStudentEdited"
  );

  await searchForStudent(page);

  const updatedRow = page.getByRole("row", {
    name: /Probe E2EStudentEdited/u,
  });

  await expect(updatedRow).toBeVisible();
  await expect(updatedRow).toContainText("Probe E2EStudentEdited");
  await expect(updatedRow).toContainText(STUDENT_EMAIL);
});

test("admin cannot create a student with a duplicate student ID", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await openNewStudentForm(page);

  await fillStudentForm(page, {
    email: "probe.e2e.student.duplicate@example.com",
    surname: "E2EStudentDuplicate",
  });

  await page.getByRole("button", { name: "Save student", exact: true }).click();
  await page.waitForLoadState("networkidle");

  await expect(page.getByRole("alert")).toContainText(
    "This student ID already exists."
  );
  await expect(page).toHaveURL(/\/admin\/students\/new/u);
  await expect(
    page.getByRole("button", { name: "Save student", exact: true })
  ).toBeVisible();

  await searchForStudent(page);

  await expect(
    page.getByRole("row", { name: /Probe E2EStudentEdited/u })
  ).toBeVisible();
  await expect(
    page.getByRole("row", { name: /E2EStudentDuplicate/u })
  ).toHaveCount(0);
});

test("admin cannot graduate a student with incomplete OJT", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await searchForStudent(page);

  const row = page.getByRole("row", { name: /Probe E2EStudentEdited/u });
  await expect(row).toBeVisible();
  await row
    .getByRole("link", { name: "Edit Probe E2EStudentEdited", exact: true })
    .click();
  await page.waitForLoadState("networkidle");

  await expect(
    page.getByLabel("Enrollment status", { exact: true })
  ).toContainText("Enrolled");

  await page.getByLabel("Enrollment status", { exact: true }).click();
  await page.getByRole("option", { name: "Graduated", exact: true }).click();
  await page.getByLabel("Official graduation date").fill("2026-05-30");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.waitForLoadState("networkidle");

  await expect(page.getByRole("alert")).toContainText(
    "Complete the required OJT before marking the student graduated."
  );
  await expect(page).toHaveURL(/\/admin\/students\//u);
});
