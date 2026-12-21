import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import {
  DEC_CASE_ASSIGN_NAME,
  DEC_CASE_REOPEN_NAME,
  DEC_COMPANY_APPROVE_NAME,
  DEC_COMPANY_REJECT_NAME,
  DEC_COMPANY_REVOKE_NAME,
  DEC_DATA_APPROVE_DETAILS,
  DEC_DATA_REJECT_DETAILS,
  DEC_MANAGER_ALPHA_NAME,
  DEC_MANAGER_BETA_NAME,
  DEC_STUDENT_NAME,
  seedAdminDecisionsFixture,
} from "./admin-decisions.fixture";
import { gotoSettled, signInAsAdmin } from "./admin.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

test.beforeAll(async () => {
  await seedAdminDecisionsFixture(guardE2eDatabase(e2eDatabaseUrl()));
});

const searchList = async (page: Page, label: string, value: string) => {
  const search = page.getByLabel(label, { exact: true });

  await expect(search).toBeVisible();
  await search.fill(value);
  await search.press("Enter");
  await page.waitForURL((url) => url.searchParams.get("search") === value);
  await page.waitForLoadState("networkidle");
};

const pickStatus = async (page: Page, status: string) => {
  await page.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: status, exact: true }).click();
  await page.waitForURL(
    (url) => url.searchParams.get("status") === status.toLowerCase()
  );
  await page.waitForLoadState("networkidle");
};

const openConfirm = async (
  page: Page,
  trigger: Locator,
  title: string,
  description: string
) => {
  await trigger.click();
  const dialog = page.getByRole("dialog");

  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: title, exact: true })
  ).toBeVisible();
  await expect(dialog.getByText(description, { exact: true })).toBeVisible();

  return dialog;
};

const submitConfirm = async (
  dialog: Locator,
  submitLabel: string,
  reason?: string
) => {
  if (reason !== undefined) {
    await dialog.getByLabel("Reason", { exact: true }).fill(reason);
  }

  await dialog.getByRole("button", { name: submitLabel, exact: true }).click();
  await expect(dialog).toBeHidden();
};

const dataRequestRow = (page: Page, details: string) =>
  page.getByRole("row").filter({ hasText: details });

test.describe("admin decisions", () => {
  test.describe.configure({ mode: "serial" });

  test("data request approval needs a reason and reads back approved", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/data-requests");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: "Data requests", exact: true })
    ).toBeVisible();

    const row = dataRequestRow(page, DEC_DATA_APPROVE_DETAILS);

    await expect(row).toContainText(DEC_STUDENT_NAME);
    await expect(
      row.getByRole("cell", { name: "Submitted", exact: true })
    ).toBeVisible();

    const dialog = await openConfirm(
      page,
      row.getByRole("button", { name: "Approve", exact: true }),
      "Approve this data request?",
      "The request closes as approved with your reason."
    );

    await expect(dialog.getByLabel("Reason", { exact: true })).toBeVisible();

    await submitConfirm(dialog, "Approve");
    await expect(page.locator("p[role='alert']")).toContainText(
      "Enter a reason."
    );
    await expect(
      dataRequestRow(page, DEC_DATA_APPROVE_DETAILS).getByRole("cell", {
        name: "Submitted",
        exact: true,
      })
    ).toBeVisible();

    const retry = await openConfirm(
      page,
      dataRequestRow(page, DEC_DATA_APPROVE_DETAILS).getByRole("button", {
        name: "Approve",
        exact: true,
      }),
      "Approve this data request?",
      "The request closes as approved with your reason."
    );

    await submitConfirm(retry, "Approve", "Dec data approval reason.");
    await expect(
      page.getByText("Data request updated", { exact: true })
    ).toBeVisible();

    const decided = dataRequestRow(page, DEC_DATA_APPROVE_DETAILS);

    await expect(
      decided.getByRole("cell", { name: "Approved", exact: true })
    ).toBeVisible();
    await expect(
      decided.getByRole("cell", { name: "Decided", exact: true })
    ).toBeVisible();
  });

  test("data request rejection with a reason reads back rejected", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/data-requests");
    await page.waitForLoadState("networkidle");

    const dialog = await openConfirm(
      page,
      dataRequestRow(page, DEC_DATA_REJECT_DETAILS).getByRole("button", {
        name: "Reject",
        exact: true,
      }),
      "Reject this data request?",
      "The request closes as rejected with your reason."
    );

    await submitConfirm(dialog, "Reject", "Dec data rejection reason.");
    await expect(
      page.getByText("Data request updated", { exact: true })
    ).toBeVisible();

    const row = dataRequestRow(page, DEC_DATA_REJECT_DETAILS);

    await expect(
      row.getByRole("cell", { name: "Rejected", exact: true })
    ).toBeVisible();
    await expect(
      row.getByRole("cell", { name: "Decided", exact: true })
    ).toBeVisible();
  });

  test("data requests status filter narrows to the decided status", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/data-requests");
    await page.waitForLoadState("networkidle");

    await pickStatus(page, "Approved");
    expect(new URL(page.url()).searchParams.get("status")).toBe("approved");
    await expect(
      dataRequestRow(page, DEC_DATA_APPROVE_DETAILS).getByRole("cell", {
        name: "Approved",
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByText(DEC_DATA_REJECT_DETAILS, { exact: true })
    ).toHaveCount(0);

    await pickStatus(page, "Rejected");
    expect(new URL(page.url()).searchParams.get("status")).toBe("rejected");
    await expect(
      dataRequestRow(page, DEC_DATA_REJECT_DETAILS).getByRole("cell", {
        name: "Rejected",
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByText(DEC_DATA_APPROVE_DETAILS, { exact: true })
    ).toHaveCount(0);

    await page.getByRole("link", { name: "Clear filters" }).click();
    await page.waitForURL((url) => url.searchParams.get("status") === null);
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByText(DEC_DATA_APPROVE_DETAILS, { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(DEC_DATA_REJECT_DETAILS, { exact: true })
    ).toBeVisible();
  });

  test("membership approval through the detail dialog reads back active", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/memberships");
    await page.waitForLoadState("networkidle");
    await searchList(
      page,
      "Search memberships (optional)",
      DEC_COMPANY_APPROVE_NAME
    );

    await page
      .getByRole("link", { name: DEC_COMPANY_APPROVE_NAME, exact: true })
      .click();
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", {
        name: DEC_COMPANY_APPROVE_NAME,
        exact: true,
      })
    ).toBeVisible();

    const facts = page.locator('section[aria-label="Membership facts"]');

    await expect(facts.getByText("Pending", { exact: true })).toBeVisible();

    const dialog = await openConfirm(
      page,
      page.getByRole("button", { name: "Approve", exact: true }),
      "Approve this membership?",
      "The employer account gains access to this company."
    );

    await expect(dialog.getByLabel("Reason", { exact: true })).toHaveCount(0);

    await submitConfirm(dialog, "Approve");
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByText("Membership updated", { exact: true })
    ).toBeVisible();
    await expect(
      page
        .locator('section[aria-label="Membership facts"]')
        .getByText("Active", { exact: true })
    ).toBeVisible();
  });

  test("membership rejection needs a reason and reads back revoked", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/memberships");
    await page.waitForLoadState("networkidle");
    await searchList(
      page,
      "Search memberships (optional)",
      DEC_COMPANY_REJECT_NAME
    );

    await page
      .getByRole("link", { name: DEC_COMPANY_REJECT_NAME, exact: true })
      .click();
    await page.waitForLoadState("networkidle");

    const dialog = await openConfirm(
      page,
      page.getByRole("button", { name: "Reject", exact: true }),
      "Reject this membership?",
      "The request closes with your reason."
    );

    await submitConfirm(dialog, "Reject");
    await expect(page.locator("p[role='alert']")).toContainText(
      "The reason is needed."
    );
    await expect(
      page
        .locator('section[aria-label="Membership facts"]')
        .getByText("Pending", { exact: true })
    ).toBeVisible();

    const retry = await openConfirm(
      page,
      page.getByRole("button", { name: "Reject", exact: true }),
      "Reject this membership?",
      "The request closes with your reason."
    );

    await submitConfirm(retry, "Reject", "Dec membership rejection reason.");
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByText("Membership updated", { exact: true })
    ).toBeVisible();
    await expect(
      page
        .locator('section[aria-label="Membership facts"]')
        .getByText("Revoked", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Dec membership rejection reason.", { exact: true })
    ).toBeVisible();
  });

  test("active membership revocation with a reason reads back revoked", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/memberships");
    await page.waitForLoadState("networkidle");
    await searchList(
      page,
      "Search memberships (optional)",
      DEC_COMPANY_REVOKE_NAME
    );

    await page
      .getByRole("link", { name: DEC_COMPANY_REVOKE_NAME, exact: true })
      .click();
    await page.waitForLoadState("networkidle");

    await expect(
      page
        .locator('section[aria-label="Membership facts"]')
        .getByText("Active", { exact: true })
    ).toBeVisible();

    const dialog = await openConfirm(
      page,
      page.getByRole("button", { name: "Revoke", exact: true }),
      "Revoke this membership?",
      "The employer account loses access to this company."
    );

    await submitConfirm(dialog, "Revoke", "Dec membership revocation reason.");
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByText("Membership updated", { exact: true })
    ).toBeVisible();
    await expect(
      page
        .locator('section[aria-label="Membership facts"]')
        .getByText("Revoked", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Dec membership revocation reason.", { exact: true })
    ).toBeVisible();
  });

  test("memberships status filter narrows to revoked memberships", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/memberships");
    await page.waitForLoadState("networkidle");

    await pickStatus(page, "Revoked");
    expect(new URL(page.url()).searchParams.get("status")).toBe("revoked");
    await expect(
      page.getByRole("link", { name: DEC_COMPANY_REJECT_NAME, exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: DEC_COMPANY_REVOKE_NAME, exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: DEC_COMPANY_APPROVE_NAME, exact: true })
    ).toHaveCount(0);

    await page.getByRole("link", { name: "Clear filters" }).click();
    await page.waitForURL((url) => url.searchParams.get("status") === null);
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("link", { name: DEC_COMPANY_APPROVE_NAME, exact: true })
    ).toBeVisible();
  });

  test("verification case assign and reassign read back the manager", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/verification");
    await page.waitForLoadState("networkidle");
    await searchList(page, "Search cases (optional)", DEC_CASE_ASSIGN_NAME);

    await page
      .getByRole("link", { name: DEC_CASE_ASSIGN_NAME, exact: true })
      .click();
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: DEC_CASE_ASSIGN_NAME, exact: true })
    ).toBeVisible();

    const facts = page.locator('section[aria-label="Case facts"]');

    await expect(
      facts.getByText("Submitted", { exact: true }).first()
    ).toBeVisible();
    await expect(facts.getByText("Unassigned", { exact: true })).toBeVisible();

    await page
      .getByRole("combobox", { name: "Company manager", exact: true })
      .click();
    await page
      .getByRole("option", { name: DEC_MANAGER_ALPHA_NAME, exact: true })
      .click();
    await page
      .getByRole("button", { name: "Assign case", exact: true })
      .click();
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByText("Case assigned", { exact: true })
    ).toBeVisible();
    await expect(page.locator("body")).toContainText(
      `Company manager: — → ${DEC_MANAGER_ALPHA_NAME}`
    );
    await expect(
      page
        .locator('section[aria-label="Case facts"]')
        .getByText(DEC_MANAGER_ALPHA_NAME, { exact: true })
    ).toBeVisible();

    await page
      .getByRole("combobox", { name: "New company manager", exact: true })
      .click();
    await page
      .getByRole("option", { name: DEC_MANAGER_BETA_NAME, exact: true })
      .click();
    await page
      .getByLabel("Reason", { exact: true })
      .fill("Dec case reassignment reason.");
    await page
      .getByRole("button", { name: "Reassign case", exact: true })
      .click();
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByText("Case reassigned", { exact: true })
    ).toBeVisible();
    await expect(page.locator("body")).toContainText(
      `Company manager: ${DEC_MANAGER_ALPHA_NAME} → ${DEC_MANAGER_BETA_NAME}`
    );
    await expect(
      page
        .locator('section[aria-label="Case facts"]')
        .getByText(DEC_MANAGER_BETA_NAME, { exact: true })
    ).toBeVisible();
  });

  test("rejected verification case reopen reads back submitted", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/verification");
    await page.waitForLoadState("networkidle");
    await searchList(page, "Search cases (optional)", DEC_CASE_REOPEN_NAME);

    await page
      .getByRole("link", { name: DEC_CASE_REOPEN_NAME, exact: true })
      .click();
    await page.waitForLoadState("networkidle");

    const facts = page.locator('section[aria-label="Case facts"]');

    await expect(
      facts.getByText("Rejected", { exact: true }).first()
    ).toBeVisible();
    await expect(
      page.getByText("Dec seeded rejection reason.", { exact: true })
    ).toBeVisible();

    const dialog = await openConfirm(
      page,
      page.getByRole("button", { name: "Reopen case", exact: true }),
      "Reopen this case?",
      "The case returns to the submitted queue with your reason."
    );

    await submitConfirm(dialog, "Reopen case", "Dec case reopen reason.");
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByText("Case reopened", { exact: true })
    ).toBeVisible();
    await expect(page.locator("body")).toContainText(
      "Status: Rejected → Submitted"
    );
    await expect(
      page
        .locator('section[aria-label="Case facts"]')
        .getByText("Submitted", { exact: true })
        .first()
    ).toBeVisible();
    await expect(
      page
        .locator('section[aria-label="Case facts"]')
        .getByText("Never reopened", { exact: true })
    ).toHaveCount(0);
  });

  test("verification cases status filter narrows by case status", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/verification");
    await page.waitForLoadState("networkidle");

    await pickStatus(page, "Submitted");
    expect(new URL(page.url()).searchParams.get("status")).toBe("submitted");
    await expect(
      page.getByRole("link", { name: DEC_CASE_ASSIGN_NAME, exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: DEC_CASE_REOPEN_NAME, exact: true })
    ).toBeVisible();

    await pickStatus(page, "Rejected");
    expect(new URL(page.url()).searchParams.get("status")).toBe("rejected");
    await expect(
      page.getByText("No cases match", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(DEC_CASE_ASSIGN_NAME, { exact: true })
    ).toHaveCount(0);

    await page.getByRole("link", { name: "Clear filters" }).click();
    await page.waitForURL((url) => url.searchParams.get("status") === null);
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("link", { name: DEC_CASE_ASSIGN_NAME, exact: true })
    ).toBeVisible();
  });
});
