import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  ORIGINAL_ADVISER_OPTION_LABEL,
  REC_ADVISER2_NAME,
  REC_ADVISER2_OPTION_LABEL,
  seedRecAdviser2Fixture,
} from "./admin-record-actions.fixture";
import {
  E2E_PROGRAM_CODE,
  E2E_PROGRAM_NAME,
  E2E_TERM_CODE,
  E2E_TERM_NAME,
  gotoSettled,
  signInAsAdmin,
} from "./admin.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

const REC_TERM_NAME = "2055-2056 A.Y. First Semester";
const REC_TERM_CODE = "2055-2056-1st";
const REC_SECTION_CODE = "BSCE3R";
const REC_COVERAGE_LABEL = `${E2E_PROGRAM_CODE} · ${E2E_TERM_CODE}`;
const HANDOFF_REASON = "Planned adviser handoff for this term.";
const ORIGINAL_ADVISER_NAME = "E2E Adviser";

const pickOption = async (
  page: Page,
  triggerName: string,
  optionName: string | RegExp,
  exact = false
) => {
  await page.getByLabel(triggerName, { exact: true }).click();
  await page.getByRole("option", { name: optionName, exact }).click();
};

const summarySection = (page: Page, label: string) =>
  page.locator(`section[aria-label="${label}"]`);

const runConfirmAction = async (
  page: Page,
  triggerName: string,
  dialogTitle: string,
  submitName: string,
  reason: string
) => {
  await page.getByRole("button", { name: triggerName, exact: true }).click();

  const dialog = page.getByRole("dialog");

  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(dialogTitle, { exact: true })).toBeVisible();

  await dialog.locator('textarea[name="reason"]').fill(reason);
  await dialog.getByRole("button", { name: submitName, exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.waitForLoadState("networkidle");
};

const openCurrentSectionCourse = async (page: Page) => {
  await gotoSettled(page, `/admin/section-courses?search=${E2E_TERM_CODE}`);
  await page.waitForLoadState("networkidle");
  await page
    .getByRole("link", { name: REC_COVERAGE_LABEL, exact: true })
    .click();
  await page.waitForURL(/\/admin\/section-courses\/[^/]+$/u);
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("heading", { name: REC_COVERAGE_LABEL, exact: true })
  ).toBeVisible();
};

const reassignAdviserOnDetail = async (page: Page, optionLabel: string) => {
  await pickOption(page, "Adviser", optionLabel, true);
  await page.getByLabel("Reason", { exact: true }).fill(HANDOFF_REASON);
  await page
    .getByRole("button", { name: "Reassign adviser", exact: true })
    .click();
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByText("Adviser reassigned", { exact: true })
  ).toBeVisible();
};

test.beforeAll(async () => {
  await seedRecAdviser2Fixture(guardE2eDatabase(e2eDatabaseUrl()));
});

test.describe("admin record actions", () => {
  test.describe.configure({ mode: "serial" });

  test("term detail archive and restore round trip", async ({ page }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, `/admin/terms?search=${REC_TERM_CODE}`);
    await page.waitForLoadState("networkidle");

    const existingTerm = page.getByRole("link", {
      name: REC_TERM_NAME,
      exact: true,
    });

    if ((await existingTerm.count()) === 0) {
      await gotoSettled(page, "/admin/terms/new");
      await page.waitForLoadState("networkidle");

      await page.getByLabel("Start date", { exact: true }).fill("2055-08-17");
      await page.getByLabel("End date", { exact: true }).fill("2055-12-18");
      await pickOption(page, "Semester", "First Semester", true);
      await pickOption(page, "State", "Planned", true);

      await expect(
        page.getByText(REC_TERM_NAME, { exact: true })
      ).toBeVisible();
      await expect(
        page.getByText(REC_TERM_CODE, { exact: true })
      ).toBeVisible();

      await page
        .getByRole("button", { name: "Create term", exact: true })
        .click();
      await page.waitForURL("**/admin/terms");
      await page.waitForLoadState("networkidle");
      await expect(
        page.getByText("Term created", { exact: true })
      ).toBeVisible();
    }

    await page.getByRole("link", { name: REC_TERM_NAME, exact: true }).click();
    await page.waitForURL(/\/admin\/terms\/[^/]+$/u);
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("heading", { name: REC_TERM_NAME, exact: true })
    ).toBeVisible();
    await expect(
      summarySection(page, "Term summary").getByText("Planned", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Archive term", exact: true })
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Archive term", exact: true })
      .click();

    const cancelDialog = page.getByRole("dialog");

    await expect(cancelDialog).toBeVisible();
    await expect(
      cancelDialog.getByText("Archive this term?", { exact: true })
    ).toBeVisible();
    await cancelDialog.locator('textarea[name="reason"]').fill("Rec cancel");
    await cancelDialog
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await expect(cancelDialog).toBeHidden();
    await expect(
      summarySection(page, "Term summary").getByText("Planned", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Restore term", exact: true })
    ).toHaveCount(0);
    await expect(page.getByText("Term archived", { exact: true })).toHaveCount(
      0
    );

    await runConfirmAction(
      page,
      "Archive term",
      "Archive this term?",
      "Archive term",
      "Rec archive term"
    );
    await expect(
      page.getByText("Term archived", { exact: true })
    ).toBeVisible();
    await expect(
      summarySection(page, "Term summary").getByText("Archived", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Restore term", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Archive term", exact: true })
    ).toHaveCount(0);

    await gotoSettled(
      page,
      `/admin/terms?search=${REC_TERM_CODE}&status=archived`
    );
    await page.waitForLoadState("networkidle");

    const archivedRow = page
      .getByRole("row")
      .filter({ hasText: REC_TERM_CODE });

    await expect(archivedRow).toBeVisible();
    await expect(
      archivedRow.getByText("Archived", { exact: true })
    ).toBeVisible();

    await archivedRow
      .getByRole("link", { name: REC_TERM_NAME, exact: true })
      .click();
    await page.waitForLoadState("networkidle");

    await runConfirmAction(
      page,
      "Restore term",
      "Restore this term?",
      "Restore term",
      "Rec restore term"
    );
    await expect(
      page.getByText("Term restored", { exact: true })
    ).toBeVisible();
    await expect(
      summarySection(page, "Term summary").getByText("Planned", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      summarySection(page, "Term summary").getByText("Archived", {
        exact: true,
      })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Archive term", exact: true })
    ).toBeVisible();

    await gotoSettled(page, `/admin/terms?search=${REC_TERM_CODE}`);
    await page.waitForLoadState("networkidle");

    const activeRow = page.getByRole("row").filter({ hasText: REC_TERM_CODE });

    await expect(activeRow).toBeVisible();
    await expect(activeRow.getByText("Archived", { exact: true })).toHaveCount(
      0
    );
  });

  test("section detail archive and restore round trip", async ({ page }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/sections/new");
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("heading", { name: "New section", exact: true })
    ).toBeVisible();

    await pickOption(page, "Program", E2E_PROGRAM_NAME);
    await expect(page.getByLabel("Program", { exact: true })).toContainText(
      E2E_PROGRAM_NAME
    );
    await pickOption(page, "Term", new RegExp(E2E_TERM_CODE, "u"));
    await pickOption(page, "Section letter", "R", true);

    await expect(
      page.getByText(REC_SECTION_CODE, { exact: true }).first()
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Create section", exact: true })
      .click();
    await page.waitForURL("**/admin/sections");
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByText("Section created", { exact: true })
    ).toBeVisible();

    await page
      .getByRole("link", { name: REC_SECTION_CODE, exact: true })
      .click();
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("heading", { name: REC_SECTION_CODE, exact: true })
    ).toBeVisible();
    await expect(
      summarySection(page, "Section summary").getByText("Active", {
        exact: true,
      })
    ).toBeVisible();

    await runConfirmAction(
      page,
      "Archive section",
      "Archive this section?",
      "Archive section",
      "Rec archive section"
    );
    await expect(
      page.getByText("Section archived", { exact: true })
    ).toBeVisible();
    await expect(
      summarySection(page, "Section summary").getByText("Archived", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Restore section", exact: true })
    ).toBeVisible();

    await gotoSettled(
      page,
      `/admin/sections?search=${REC_SECTION_CODE}&status=archived`
    );
    await page.waitForLoadState("networkidle");

    const archivedRow = page
      .getByRole("row")
      .filter({ hasText: REC_SECTION_CODE });

    await expect(archivedRow).toBeVisible();
    await expect(
      archivedRow.getByText("Archived", { exact: true })
    ).toBeVisible();

    await archivedRow
      .getByRole("link", { name: REC_SECTION_CODE, exact: true })
      .click();
    await page.waitForLoadState("networkidle");

    await runConfirmAction(
      page,
      "Restore section",
      "Restore this section?",
      "Restore section",
      "Rec restore section"
    );
    await expect(
      page.getByText("Section restored", { exact: true })
    ).toBeVisible();
    await expect(
      summarySection(page, "Section summary").getByText("Active", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Archive section", exact: true })
    ).toBeVisible();
  });

  test("section course reassign and archive restore round trip", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/section-courses/new");
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("heading", { name: "New section course", exact: true })
    ).toBeVisible();

    await pickOption(page, "Program", E2E_PROGRAM_NAME);
    await pickOption(page, "Term", E2E_TERM_NAME);
    await pickOption(page, "Adviser", ORIGINAL_ADVISER_OPTION_LABEL, true);

    await page
      .getByRole("button", { name: "Create section course", exact: true })
      .click();
    await page.waitForURL(/\/admin\/section-courses\/[^/]+$/u);
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByText("Program adviser assigned", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: REC_COVERAGE_LABEL, exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(`Adviser ${ORIGINAL_ADVISER_NAME}`, { exact: true })
    ).toBeVisible();

    await reassignAdviserOnDetail(page, REC_ADVISER2_OPTION_LABEL);
    await expect(page.locator("body")).toContainText(
      `Adviser: ${ORIGINAL_ADVISER_NAME} → ${REC_ADVISER2_NAME}`
    );
    await expect(
      page.getByRole("heading", { name: REC_COVERAGE_LABEL, exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(`Adviser ${REC_ADVISER2_NAME}`, { exact: true })
    ).toBeVisible();
    await expect(page.getByLabel("Adviser", { exact: true })).toContainText(
      REC_ADVISER2_OPTION_LABEL
    );
    await openCurrentSectionCourse(page);
    await expect(
      page.getByText(`Adviser ${REC_ADVISER2_NAME}`, { exact: true })
    ).toBeVisible();

    await reassignAdviserOnDetail(page, ORIGINAL_ADVISER_OPTION_LABEL);
    await expect(page.locator("body")).toContainText(
      `Adviser: ${REC_ADVISER2_NAME} → ${ORIGINAL_ADVISER_NAME}`
    );
    await expect(
      page.getByText(`Adviser ${ORIGINAL_ADVISER_NAME}`, { exact: true })
    ).toBeVisible();
    await openCurrentSectionCourse(page);
    await expect(
      page.getByText(`Adviser ${ORIGINAL_ADVISER_NAME}`, { exact: true })
    ).toBeVisible();
    await expect(page.getByLabel("Adviser", { exact: true })).toContainText(
      ORIGINAL_ADVISER_OPTION_LABEL
    );

    await runConfirmAction(
      page,
      "Archive section course",
      "Archive this section course?",
      "Archive section course",
      "Rec archive section course"
    );
    await expect(
      page.getByText("Section course archived", { exact: true })
    ).toBeVisible();
    await expect(page.locator("body")).toContainText(
      "Status: Active → Archived"
    );
    await expect(
      summarySection(page, "Section course summary").getByText("Archived", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Restore section course", exact: true })
    ).toBeVisible();

    await runConfirmAction(
      page,
      "Restore section course",
      "Restore this section course?",
      "Restore section course",
      "Rec restore section course"
    );
    await expect(
      page.getByText("Section course restored", { exact: true })
    ).toBeVisible();
    await expect(page.locator("body")).toContainText(
      "Status: Archived → Active"
    );
    await expect(
      summarySection(page, "Section course summary").getByText("Active", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByText(`Adviser ${ORIGINAL_ADVISER_NAME}`, { exact: true })
    ).toBeVisible();
  });

  test("section courses list bulk reassign round trip", async ({ page }) => {
    await signInAsAdmin(page);

    const bulkReassign = async (optionLabel: string) => {
      await gotoSettled(page, `/admin/section-courses?search=${E2E_TERM_CODE}`);
      await page.waitForLoadState("networkidle");

      const row = page.getByRole("row").filter({ hasText: REC_COVERAGE_LABEL });

      await expect(row).toBeVisible();
      await row.getByRole("checkbox").click();
      await expect(
        page.getByText(/^1 of \d+ row\(s\) selected\.$/u)
      ).toBeVisible();

      await pickOption(page, "Adviser", optionLabel, true);
      await page
        .getByLabel("Reason (optional)", { exact: true })
        .fill(HANDOFF_REASON);
      await page
        .getByRole("button", {
          name: "Reassign selected advisers",
          exact: true,
        })
        .click();
      await page.waitForURL("**/admin/section-courses");
      await page.waitForLoadState("networkidle");
      await expect(
        page.getByText("Section courses reassigned", { exact: true })
      ).toBeVisible();
      await expect(
        page.getByText("1 section courses reassigned.", { exact: true })
      ).toBeVisible();
    };

    await bulkReassign(REC_ADVISER2_OPTION_LABEL);

    await gotoSettled(page, `/admin/section-courses?search=${E2E_TERM_CODE}`);
    await page.waitForLoadState("networkidle");

    const reassignedRow = page
      .getByRole("row")
      .filter({ hasText: REC_COVERAGE_LABEL });

    await expect(reassignedRow).toBeVisible();
    await expect(reassignedRow).toContainText(REC_ADVISER2_NAME);
    await expect(
      reassignedRow.getByText(ORIGINAL_ADVISER_NAME, { exact: true })
    ).toHaveCount(0);

    await bulkReassign(ORIGINAL_ADVISER_OPTION_LABEL);

    await gotoSettled(page, `/admin/section-courses?search=${E2E_TERM_CODE}`);
    await page.waitForLoadState("networkidle");

    const restoredRow = page
      .getByRole("row")
      .filter({ hasText: REC_COVERAGE_LABEL });

    await expect(restoredRow).toBeVisible();
    await expect(restoredRow).toContainText(ORIGINAL_ADVISER_NAME);

    await openCurrentSectionCourse(page);
    await expect(
      page.getByText(`Adviser ${ORIGINAL_ADVISER_NAME}`, { exact: true })
    ).toBeVisible();
    await expect(
      summarySection(page, "Section course summary").getByText("Active", {
        exact: true,
      })
    ).toBeVisible();
  });
});
