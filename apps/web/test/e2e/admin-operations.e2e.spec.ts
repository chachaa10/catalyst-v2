import type { Page } from "@playwright/test";

import {
  OPS_COMPANY_NAME,
  OPS_COMPANY_SLUG,
  seedAdminOperationsFixture,
} from "./admin-operations.fixture";
import { gotoSettled, signInAsAdmin } from "./admin.fixture";
import { e2eDatabaseUrl } from "./env";
import { expect, test } from "./rate-limit.fixture";
import { useSeededAdminSession } from "./session.fixture";

const inviteeEmail = "ops.invitee.e2e@example.com";
const inviteeName = "Ops Invitee";

const searchStaff = async (page: Page) => {
  const staffSearch = page.getByLabel(
    "Search by name, email, role, or state (optional)",
    { exact: true }
  );

  await staffSearch.fill(inviteeEmail);
  await staffSearch.press("Enter");
  await page.waitForURL(
    (url) => url.searchParams.get("search") === inviteeEmail
  );
  await page.waitForLoadState("networkidle");
};

const staffRow = (page: Page) =>
  page.getByRole("row").filter({ hasText: inviteeEmail }).first();

const applyCompanyStatus = async (
  page: Page,
  entry: { label: string; value: string; visible: boolean }
) => {
  const status = page.getByRole("combobox", { name: "Status" });

  const companyLink = page.getByRole("link", {
    name: OPS_COMPANY_NAME,
    exact: true,
  });

  await status.click();
  await page.getByRole("option", { name: entry.label, exact: true }).click();
  await page.waitForURL(
    (url) => url.searchParams.get("status") === entry.value
  );
  await page.waitForLoadState("networkidle");
  expect(new URL(page.url()).searchParams.get("status")).toBe(entry.value);
  await expect(status).toHaveAttribute("aria-label", `Status: ${entry.label}`);

  if (entry.visible) {
    await expect(companyLink).toBeVisible();
  } else {
    await expect(companyLink).toHaveCount(0);
    await expect(
      page.getByText("No companies match", { exact: true })
    ).toBeVisible();
  }
};

test.describe("admin operations", () => {
  test.describe.configure({ mode: "serial" });

  test("publishes and edits an important school announcement", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/announcements");
    await page.getByLabel("Title", { exact: true }).fill("School calendar");
    await page
      .getByLabel("Message", { exact: true })
      .fill("Classes resume next week.");
    await page.getByRole("checkbox", { name: /Important/u }).check();
    await page.getByRole("button", { name: "Publish now" }).click();
    await expect(
      page.getByRole("heading", {
        name: "School calendar · Important",
        exact: true,
      })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Edit", exact: true })
      .first()
      .click();
    await page.getByLabel("Title", { exact: true }).fill("Updated calendar");
    await page.getByRole("button", { name: "Update announcement" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Updated calendar · Important · Edited",
      })
    ).toBeVisible();
  });

  test("schedules a school announcement without publishing early", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/announcements");
    await page.getByLabel("Title", { exact: true }).fill("Future notice");
    await page
      .getByLabel("Message", { exact: true })
      .fill("Future notice for the school.");
    await page.getByLabel(/Publish at/u).fill("2099-01-02T10:00");
    await page.getByRole("button", { name: "Schedule announcement" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Scheduled “Future notice”" })
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Scheduled announcements" })
        .getByRole("heading", { name: "Future notice", exact: true })
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Published announcements" })
        .getByRole("heading", { name: "Future notice", exact: true })
    ).toHaveCount(0);
  });

  test("original cohort totals have no individual progress links", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin");
    const cohort = page.getByRole("region", { name: "Active term OJT cohort" });
    await expect(cohort.getByRole("term")).toHaveText([
      "Enrolled",
      "With Placement",
      "Deployed",
      "Completed",
    ]);
    await expect(cohort.getByRole("definition")).toHaveText([
      /^\d+$/u,
      /^\d+$/u,
      /^\d+$/u,
      /^\d+$/u,
    ]);
    await expect(cohort.getByRole("link")).toHaveCount(0);
  });

  test("invited staff account deactivates and reactivates from its row", async ({
    page,
  }) => {
    await signInAsAdmin(page);

    await gotoSettled(page, "/admin/staff/invite");
    await page.waitForLoadState("networkidle");

    await page.getByLabel("Name", { exact: true }).fill(inviteeName);
    await page.getByLabel("Email", { exact: true }).fill(inviteeEmail);
    await page.getByRole("combobox", { name: "Role" }).click();
    await page.getByRole("option", { name: "Adviser", exact: true }).click();
    await page
      .getByRole("button", { name: "Create invitation", exact: true })
      .click();

    await expect(
      page.getByRole("heading", { name: "Invitation created" })
    ).toBeVisible();

    await gotoSettled(page, "/admin/staff");
    await page.waitForLoadState("networkidle");
    await searchStaff(page);

    await expect(staffRow(page)).toBeVisible();
    await expect(staffRow(page)).toContainText(inviteeName);
    await expect(staffRow(page)).toContainText("Invited");

    await staffRow(page)
      .getByRole("button", { name: "Deactivate", exact: true })
      .click();

    const deactivateDialog = page.getByRole("alertdialog");

    await expect(deactivateDialog).toBeVisible();
    await expect(
      deactivateDialog.getByRole("heading", {
        name: "Deactivate this staff account?",
      })
    ).toBeVisible();
    await deactivateDialog
      .getByLabel("Reason", { exact: true })
      .fill("Ops e2e deactivation probe reason.");
    await deactivateDialog
      .getByRole("button", { name: "Deactivate", exact: true })
      .click();
    await page.waitForURL("**/admin/staff");
    await page.waitForLoadState("networkidle");
    await searchStaff(page);

    await expect(staffRow(page)).toBeVisible();
    await expect(staffRow(page)).toContainText("Deactivated");
    await expect(
      staffRow(page).getByRole("button", {
        name: "Deactivate",
        exact: true,
      })
    ).toHaveCount(0);

    await staffRow(page)
      .getByRole("button", { name: "Reactivate", exact: true })
      .click();

    const reactivateDialog = page.getByRole("alertdialog");

    await expect(reactivateDialog).toBeVisible();
    await expect(
      reactivateDialog.getByRole("heading", {
        name: "Reactivate this staff account?",
      })
    ).toBeVisible();
    await reactivateDialog
      .getByRole("button", { name: "Reactivate", exact: true })
      .click();
    await page.waitForLoadState("networkidle");
    await gotoSettled(page, "/admin/staff");
    await page.waitForLoadState("networkidle");
    await searchStaff(page);

    await expect(staffRow(page)).toBeVisible();
    await expect(staffRow(page)).toContainText("Active");
    await expect(
      staffRow(page).getByRole("button", {
        name: "Deactivate",
        exact: true,
      })
    ).toBeVisible();
    await expect(
      staffRow(page).getByRole("button", {
        name: "Reactivate",
        exact: true,
      })
    ).toHaveCount(0);
  });

  test("company status filter narrows through the URL and the detail reads back", async ({
    page,
  }) => {
    await seedAdminOperationsFixture(e2eDatabaseUrl());
    await useSeededAdminSession(page.context());
    await gotoSettled(page, "/admin/companies");
    await page.waitForLoadState("networkidle");

    const search = page.getByLabel("Search companies (optional)", {
      exact: true,
    });

    await search.fill(OPS_COMPANY_NAME);
    await search.press("Enter");
    await page.waitForURL(
      (url) => url.searchParams.get("search") === OPS_COMPANY_NAME
    );
    await page.waitForLoadState("networkidle");

    const companyLink = page.getByRole("link", {
      name: OPS_COMPANY_NAME,
      exact: true,
    });

    const status = page.getByRole("combobox", { name: "Status" });

    await applyCompanyStatus(page, {
      label: "Pending",
      value: "pending",
      visible: false,
    });
    await applyCompanyStatus(page, {
      label: "Approved",
      value: "approved",
      visible: true,
    });
    await applyCompanyStatus(page, {
      label: "Rejected",
      value: "rejected",
      visible: false,
    });

    await status.click();
    await page
      .getByRole("option", { name: "All statuses", exact: true })
      .click();
    await page.waitForURL(
      (url) =>
        url.searchParams.get("status") === null ||
        url.searchParams.get("status") === ""
    );
    await page.waitForLoadState("networkidle");

    const clearedStatus = new URL(page.url()).searchParams.get("status");

    expect(clearedStatus === null || clearedStatus === "").toBe(true);
    await expect(status).toHaveAttribute("aria-label", "Status");
    await expect(companyLink).toBeVisible();

    await status.click();
    await page.getByRole("option", { name: "Approved", exact: true }).click();
    await page.waitForURL(
      (url) => url.searchParams.get("status") === "approved"
    );
    await page.waitForLoadState("networkidle");
    await companyLink.click();
    await page.waitForURL(`**/admin/companies/${OPS_COMPANY_SLUG}`);
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: OPS_COMPANY_NAME, exact: true })
    ).toBeVisible();

    const facts = page.getByRole("region", { name: "Company facts" });

    await expect(facts).toBeVisible();
    await expect(facts.getByText("Approved", { exact: true })).toBeVisible();
    await expect(facts.getByText("Active", { exact: true })).toBeVisible();
    await expect(
      facts.getByText("Civil Engineering", { exact: true })
    ).toBeVisible();
    await expect(
      facts.getByText("Ops Address 1, Bocaue, Bulacan", { exact: true })
    ).toBeVisible();
    await expect(
      facts.getByText("Ops Representative", { exact: true })
    ).toBeVisible();
    await expect(
      facts.getByText("ops.company@example.com", { exact: true })
    ).toBeVisible();
    await expect(facts.getByText("2 members", { exact: true })).toBeVisible();
    await expect(facts.getByText("1 placement", { exact: true })).toBeVisible();

    await expect(
      page.getByRole("heading", { name: "Audit history", exact: true })
    ).toBeVisible();

    const auditRow = page
      .getByRole("row")
      .filter({ hasText: "company.verified" });

    await expect(auditRow).toBeVisible();
    await expect(auditRow).toContainText("Done");
    await expect(auditRow).toContainText("Ops e2e seeded verification.");

    const representativeSection = page.getByRole("region", {
      name: "Representative access",
    });

    await expect(representativeSection).toContainText("Ops Representative");
    await expect(representativeSection).toContainText("Company Auditor");
    await expect(
      representativeSection.getByRole("button", {
        name: "Deactivate representative",
      })
    ).toHaveCount(0);

    const { origin } = new URL(page.url());

    const denied = await page.request.post(
      `${origin}/admin/companies/${OPS_COMPANY_SLUG}?/deactivateRepresentative`,
      {
        form: {
          reason: "Ops e2e direct representative deactivation probe.",
          userId: "1",
        },
        headers: { origin },
      }
    );

    expect(denied.status()).toBe(403);

    await gotoSettled(page, `/admin/companies/${OPS_COMPANY_SLUG}`);
    await expect(
      page
        .getByRole("region", { name: "Representative access" })
        .getByText("Ops Representative", { exact: false })
    ).toBeVisible();
  });
});
