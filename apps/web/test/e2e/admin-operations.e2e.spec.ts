import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  OPS_COMPANY_NAME,
  OPS_COMPANY_SLUG,
  readAdminOperationsRetainedRecords,
  seedAdminOperationsFixture,
} from "./admin-operations.fixture";
import { gotoSettled, signInAsAdmin } from "./admin.fixture";
import { e2eDatabaseUrl } from "./env";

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

    const deactivateDialog = page.getByRole("dialog");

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

    const reactivateDialog = page.getByRole("dialog");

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
    await signInAsAdmin(page);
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
    await applyCompanyStatus(page, {
      label: "Suspended",
      value: "suspended",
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
  });

  test("Admin cannot open retired routes or submit placement decisions", async ({
    page,
  }) => {
    await seedAdminOperationsFixture(e2eDatabaseUrl());
    await signInAsAdmin(page);
    const before = await readAdminOperationsRetainedRecords(e2eDatabaseUrl());

    const paths = [
      "/admin/placements",
      "/admin/placements/ops-placement",
      "/admin/reports",
      "/admin/reports/export",
      "/admin/reports/student-progress",
      "/admin/reports/student-progress/export",
      "/admin/data-requests",
    ];

    const responses = await Promise.all(
      paths.map(async (href) => await page.request.get(href))
    );

    for (const response of responses) {
      expect(response.status()).toBe(404);
    }

    const path = "/admin/placements/ops-placement?/terminate";

    const submission = await page.request.post(path, {
      form: { reason: "Retired route check" },
      headers: { origin: new URL(page.url()).origin },
    });

    expect(submission.status()).toBe(404);

    const companyPage = await page.request.get("/admin/companies");
    expect(companyPage.status()).toBe(200);
    expect(
      await readAdminOperationsRetainedRecords(e2eDatabaseUrl())
    ).toStrictEqual(before);
    expect(before).toStrictEqual({
      company: {
        archivedAt: null,
        registeredName: OPS_COMPANY_NAME,
        status: "verified",
      },
      placement: { endReason: null, endedAt: null, status: "active" },
      timeRecord: { renderedMinutes: 480, status: "approved" },
    });
  });
});
