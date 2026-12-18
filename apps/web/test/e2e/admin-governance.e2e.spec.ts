import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  GOV_SECTION_TITLE,
  GOV_TERM_CODE,
  GOV_TERM_NAME,
  GOV_TERM_SLUG,
  GOV_TERM_TITLE,
  seedAdminGovernanceFixture,
} from "./admin-governance.fixture";
import { E2E_TERM_CODE, gotoSettled, signInAsAdmin } from "./admin.fixture";
import { e2eDatabaseUrl } from "./env";

const chooseOption = async (
  page: Page,
  triggerName: string,
  optionName: string
) => {
  await page.getByRole("combobox", { name: triggerName, exact: true }).click();
  await page.getByRole("option", { name: optionName, exact: true }).click();
};

const applyFilterInput = async (
  page: Page,
  triggerName: RegExp,
  inputLabel: string,
  value: string
) => {
  await page.getByRole("button", { name: triggerName }).click();

  const input = page.getByRole("textbox", {
    name: inputLabel.replace(" (optional)", ""),
    exact: true,
  });

  await expect(input).toBeVisible();
  await input.fill(value);
  await input.press("Enter");
};

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

let governanceAdminId = "";

test.describe("admin governance", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    const seeded = await seedAdminGovernanceFixture(e2eDatabaseUrl());

    governanceAdminId = seeded.adminId;
  });

  test("archive type and date filters narrow the list and open the archived term", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/archive");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: "Archive", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: GOV_TERM_TITLE, exact: true })
    ).toBeVisible();

    await chooseOption(page, "Type", "Term");
    await page.waitForURL((url) => url.searchParams.get("type") === "term");
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("type")).toBe("term");
    await expect(
      page.getByRole("combobox", { name: "Type", exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByRole("combobox", { name: "Type: Term", exact: true })
    ).toHaveAttribute("aria-label", "Type: Term");
    await expect(
      page.getByRole("link", { name: GOV_TERM_TITLE, exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(GOV_SECTION_TITLE, { exact: true })
    ).toHaveCount(0);

    await applyFilterInput(page, /^From$/u, "From (optional)", "2052-01-01");
    await page.waitForURL(
      (url) => url.searchParams.get("from") === "2052-01-01"
    );
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("from")).toBe("2052-01-01");
    await expect(
      page.getByRole("button", { name: "From: 2052-01-01", exact: true })
    ).toHaveAttribute("aria-label", "From: 2052-01-01");
    await expect(
      page.getByRole("link", { name: GOV_TERM_TITLE, exact: true })
    ).toBeVisible();

    await applyFilterInput(page, /^To$/u, "To (optional)", "2052-01-31");
    await page.waitForURL((url) => url.searchParams.get("to") === "2052-01-31");
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("to")).toBe("2052-01-31");
    await expect(
      page.getByRole("button", { name: "To: 2052-01-31", exact: true })
    ).toHaveAttribute("aria-label", "To: 2052-01-31");
    await expect(
      page.getByRole("link", { name: GOV_TERM_TITLE, exact: true })
    ).toBeVisible();

    await applyFilterInput(page, /^From:/u, "From (optional)", "2052-02-01");
    await page.waitForURL(
      (url) => url.searchParams.get("from") === "2052-02-01"
    );
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("from")).toBe("2052-02-01");
    await expect(
      page.getByText("No archived records match", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Try a different type or date range.", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: GOV_TERM_TITLE, exact: true })
    ).toHaveCount(0);

    await page.getByRole("link", { name: "Clear filters" }).click();
    await page.waitForURL(
      (url) =>
        url.searchParams.get("type") === null &&
        url.searchParams.get("from") === null &&
        url.searchParams.get("to") === null
    );
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("type")).toBeNull();
    expect(new URL(page.url()).searchParams.get("from")).toBeNull();
    expect(new URL(page.url()).searchParams.get("to")).toBeNull();
    await expect(
      page.getByRole("link", { name: GOV_TERM_TITLE, exact: true })
    ).toBeVisible();

    await page.getByRole("link", { name: GOV_TERM_TITLE, exact: true }).click();
    await page.waitForURL(
      (url) =>
        url.searchParams.get("id") === GOV_TERM_SLUG &&
        url.searchParams.get("recordType") === "term"
    );
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("id")).toBe(GOV_TERM_SLUG);
    expect(new URL(page.url()).searchParams.get("recordType")).toBe("term");

    const record = page.locator('section[aria-label="Archived record"]');

    await expect(record).toBeVisible();
    await expect(
      record.getByRole("heading", { name: GOV_TERM_TITLE, exact: true })
    ).toBeVisible();
    await expect(record.getByText("Term", { exact: true })).toBeVisible();
    await expect(record.getByText(/Archived Jan 15, 2052/u)).toBeVisible();
    await expect(record.getByText("Code", { exact: true })).toBeVisible();
    await expect(
      record.getByText("2051-2052 FIRST", { exact: true })
    ).toBeVisible();
    await expect(record.getByText("Name", { exact: true })).toBeVisible();
    await expect(
      record.locator("dd").getByText(GOV_TERM_TITLE, { exact: true })
    ).toBeVisible();
    await expect(record.getByText("Period", { exact: true })).toBeVisible();
    await expect(
      record.getByText("2051-08-17 to 2051-12-18", { exact: true })
    ).toBeVisible();
    await expect(record.getByText("State", { exact: true })).toBeVisible();
    await expect(record.getByText("Upcoming", { exact: true })).toBeVisible();
    await expect(
      record.getByText("Sections: 10", { exact: true })
    ).toBeVisible();
  });

  test("archive pager moves to the next page and back", async ({ page }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/archive?size=10");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("link", { name: GOV_TERM_TITLE, exact: true })
    ).toBeVisible();
    await expect(page.getByText(/Page 1 of \d+/u)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Previous", exact: true })
    ).toHaveCount(0);

    const next = page.getByRole("link", { name: "Next", exact: true });

    await expect(next).toBeVisible();
    await next.click();
    await page.waitForURL((url) => url.searchParams.get("page") === "2");
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("page")).toBe("2");
    await expect(page.getByText(/Page 2 of \d+/u)).toBeVisible();

    const previous = page.getByRole("link", {
      name: "Previous",
      exact: true,
    });

    await expect(previous).toBeVisible();
    await previous.click();
    await page.waitForURL((url) => url.searchParams.get("page") === "1");
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("page")).toBe("1");
    await expect(page.getByText(/Page 1 of \d+/u)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Previous", exact: true })
    ).toHaveCount(0);
    await expect(next).toBeVisible();
    await expect(
      page.getByRole("link", { name: GOV_TERM_TITLE, exact: true })
    ).toBeVisible();
  });

  test("restores the archived term through the term page", async ({ page }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, `/admin/terms/${GOV_TERM_SLUG}`);
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: GOV_TERM_NAME, exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Archive", exact: true })
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Restore term", exact: true })
      .click();

    const dialog = page.getByRole("dialog");

    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("heading", { name: "Restore this term?", exact: true })
    ).toBeVisible();
    await dialog
      .getByRole("button", { name: "Restore term", exact: true })
      .click();
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByText("Term restored", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(
        `Term ${GOV_TERM_NAME} (${GOV_TERM_CODE}) restored. It appears in terms again.`,
        { exact: true }
      )
    ).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Archive term", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Restore term", exact: true })
    ).toHaveCount(0);
  });

  test("audit filters narrow to the restored-term row and clearing restores it", async ({
    page,
  }) => {
    const today = new Date();
    const yesterdayIso = isoDay(new Date(today.getTime() - 86_400_000));
    const tomorrowIso = isoDay(new Date(today.getTime() + 86_400_000));

    const afterTomorrowIso = isoDay(new Date(today.getTime() + 172_800_000));

    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/audit");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: "Audit trail", exact: true })
    ).toBeVisible();

    await applyFilterInput(
      page,
      /^Target ID$/u,
      "Target ID (optional)",
      GOV_TERM_SLUG
    );
    await page.waitForURL(
      (url) => url.searchParams.get("targetId") === GOV_TERM_SLUG
    );
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("targetId")).toBe(
      GOV_TERM_SLUG
    );
    await expect(
      page.getByText("term.restored", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(GOV_TERM_SLUG, { exact: true }).first()
    ).toBeVisible();
    await expect(page.getByText("Done", { exact: true }).first()).toBeVisible();

    await applyFilterInput(
      page,
      /^Action$/u,
      "Action (optional)",
      "term.restored"
    );
    await page.waitForURL(
      (url) => url.searchParams.get("action") === "term.restored"
    );
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("action")).toBe(
      "term.restored"
    );
    await expect(
      page.getByText("term.restored", { exact: true })
    ).toBeVisible();

    await chooseOption(page, "Outcome", "Done");
    await page.waitForURL((url) => url.searchParams.get("outcome") === "done");
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("outcome")).toBe("done");
    await expect(
      page.getByRole("combobox", { name: "Outcome: Done", exact: true })
    ).toHaveAttribute("aria-label", "Outcome: Done");
    await expect(
      page.getByText("term.restored", { exact: true })
    ).toBeVisible();

    await chooseOption(page, "Target type", "Academic term");
    await page.waitForURL(
      (url) => url.searchParams.get("targetType") === "academic_term"
    );
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("targetType")).toBe(
      "academic_term"
    );
    await expect(
      page.getByRole("combobox", {
        name: "Target type: Academic term",
        exact: true,
      })
    ).toHaveAttribute("aria-label", "Target type: Academic term");
    await expect(
      page.getByText("term.restored", { exact: true })
    ).toBeVisible();

    await applyFilterInput(
      page,
      /^Actor ID$/u,
      "Actor ID (optional)",
      governanceAdminId
    );
    await page.waitForURL(
      (url) => url.searchParams.get("actorId") === governanceAdminId
    );
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("actorId")).toBe(
      governanceAdminId
    );
    await expect(
      page.getByRole("button", {
        name: `Actor ID: ${governanceAdminId}`,
        exact: true,
      })
    ).toHaveAttribute("aria-label", `Actor ID: ${governanceAdminId}`);
    await expect(
      page.getByText("term.restored", { exact: true })
    ).toBeVisible();

    await applyFilterInput(page, /^From$/u, "From (optional)", yesterdayIso);
    await page.waitForURL(
      (url) => url.searchParams.get("from") === yesterdayIso
    );
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("from")).toBe(yesterdayIso);
    await expect(
      page.getByText("term.restored", { exact: true })
    ).toBeVisible();

    await applyFilterInput(page, /^To$/u, "To (optional)", tomorrowIso);
    await page.waitForURL((url) => url.searchParams.get("to") === tomorrowIso);
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("to")).toBe(tomorrowIso);
    await expect(
      page.getByText("term.restored", { exact: true })
    ).toBeVisible();

    await applyFilterInput(
      page,
      /^From:/u,
      "From (optional)",
      afterTomorrowIso
    );
    await page.waitForURL(
      (url) => url.searchParams.get("from") === afterTomorrowIso
    );
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("from")).toBe(afterTomorrowIso);
    await expect(
      page.getByText("No audit records match", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Try a different filter.", { exact: true })
    ).toBeVisible();
    await expect(page.getByText("term.restored", { exact: true })).toHaveCount(
      0
    );

    await page.getByRole("link", { name: "Clear filters" }).click();
    await page.waitForURL(
      (url) =>
        url.searchParams.get("action") === null &&
        url.searchParams.get("outcome") === null &&
        url.searchParams.get("targetType") === null &&
        url.searchParams.get("targetId") === null &&
        url.searchParams.get("actorId") === null &&
        url.searchParams.get("from") === null &&
        url.searchParams.get("to") === null
    );
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("targetId")).toBeNull();
    await expect(
      page.getByText("term.restored", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(GOV_TERM_SLUG, { exact: true }).first()
    ).toBeVisible();

    await page
      .getByRole("link", { name: "Archived records", exact: true })
      .click();
    await page.waitForURL("**/admin/archive");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: "Archive", exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(GOV_SECTION_TITLE, { exact: true })
    ).toBeVisible();
  });

  test("audit pager renders only when a second page exists", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/audit?size=10");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: "Audit trail", exact: true })
    ).toBeVisible();

    const pager = page.getByText(/Page 1 of \d+/u);

    if ((await pager.count()) > 0) {
      await expect(pager).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Previous", exact: true })
      ).toHaveCount(0);

      const next = page.getByRole("link", { name: "Next", exact: true });

      await expect(next).toBeVisible();
      await next.click();
      await page.waitForURL((url) => url.searchParams.get("page") === "2");
      await page.waitForLoadState("networkidle");

      expect(new URL(page.url()).searchParams.get("page")).toBe("2");
      await expect(page.getByText(/Page 2 of \d+/u)).toBeVisible();

      const previous = page.getByRole("link", {
        name: "Previous",
        exact: true,
      });

      await expect(previous).toBeVisible();
      await previous.click();
      await page.waitForURL((url) => url.searchParams.get("page") === "1");
      await page.waitForLoadState("networkidle");

      expect(new URL(page.url()).searchParams.get("page")).toBe("1");
      await expect(page.getByText(/Page 1 of \d+/u)).toBeVisible();
    } else {
      await expect(
        page.getByRole("link", { name: "Previous", exact: true })
      ).toHaveCount(0);
      await expect(
        page.getByRole("link", { name: "Next", exact: true })
      ).toHaveCount(0);
      await expect(page.getByText(/Page 1 of \d+/u)).toHaveCount(0);
    }
  });

  test("permission switch group save persists across reload", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/permissions");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: "Permission matrix", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Save Account permissions",
        exact: true,
      })
    ).toBeVisible();

    await chooseOption(page, "Switch group", "Term");
    await page.waitForURL((url) => url.searchParams.get("group") === "term");
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("group")).toBe("term");

    const matrix = page.locator('section[aria-label="Permission matrix"]');

    const cell = page.getByRole("checkbox", {
      name: "Student may Read Term",
      exact: true,
    });

    const save = page.getByRole("button", {
      name: "Save Term permissions",
      exact: true,
    });

    await expect(
      matrix.getByText("Term", { exact: true }).first()
    ).toBeVisible();
    await expect(save).toBeVisible();
    await expect(cell).toBeChecked();

    try {
      const abortPattern =
        /Failed to fetch|net::ERR_|Execution context was destroyed|execution-context-destroyed|navigated away|Target page, context or browser has been closed|page has been closed|page closed|target closed|hmr_reload|hmr reload/iu;

      const mainSaveAttempt = async (attempt: number) => {
        try {
          let restoreCheckedSave = false;

          if (attempt > 0) {
            await gotoSettled(page, "/admin/permissions?group=term");
            await page.waitForLoadState("networkidle");
            await expect(cell).toBeVisible();

            restoreCheckedSave = !(await cell.isChecked());
          }

          await cell.click();

          if (restoreCheckedSave) {
            await expect(cell).toBeChecked();
            await save.click();
            await page.waitForURL(
              (url) => url.searchParams.get("group") === "term"
            );
            await page.waitForLoadState("networkidle");
            await expect(
              page.getByText("Permissions saved", { exact: true })
            ).toBeVisible();

            await gotoSettled(page, "/admin/permissions?group=term");
            await page.waitForLoadState("networkidle");
            await cell.click();
          }

          await expect(cell).not.toBeChecked();
          await save.click();
          await page.waitForURL(
            (url) => url.searchParams.get("group") === "term"
          );
          await page.waitForLoadState("networkidle");
          await expect(
            page.getByText("Permissions saved", { exact: true })
          ).toBeVisible();

          return true;
        } catch (error) {
          if (attempt >= 2 || !abortPattern.test(String(error))) {
            throw error;
          }

          return await mainSaveAttempt(attempt + 1);
        }
      };

      const saved = await mainSaveAttempt(0);

      expect(saved).toBe(true);

      await expect(
        page.getByText("Permissions saved", { exact: true })
      ).toBeVisible();
      await expect(
        page.getByText(
          "Permissions saved for the term group. The matrix now uses the saved permissions.",
          { exact: true }
        )
      ).toBeVisible();
      await expect(
        page.getByText(
          "Permission changes cannot be stored in the current schema.",
          { exact: true }
        )
      ).toHaveCount(0);

      await gotoSettled(page, "/admin/permissions?group=term");
      await page.waitForLoadState("networkidle");
      await expect(
        page.getByRole("checkbox", {
          name: "Student may Read Term",
          exact: true,
        })
      ).not.toBeChecked();
    } finally {
      const restoreAttempt = async (attempt: number) => {
        if (attempt >= 3) {
          return;
        }

        let verified = false;

        try {
          await gotoSettled(page, "/admin/permissions?group=term");
          await page.waitForLoadState("networkidle");

          const restoreCell = page.getByRole("checkbox", {
            name: "Student may Read Term",
            exact: true,
          });

          await expect(restoreCell).toBeVisible();

          if (await restoreCell.isChecked()) {
            verified = true;
          } else {
            await restoreCell.click();
            await expect(restoreCell).toBeChecked();

            await page
              .getByRole("button", {
                name: "Save Term permissions",
                exact: true,
              })
              .click();
            await page.waitForURL(
              (url) => url.searchParams.get("group") === "term"
            );
            await expect(
              page.getByText("Permissions saved", { exact: true })
            ).toBeVisible({ timeout: 10_000 });

            await gotoSettled(page, "/admin/permissions?group=term");
            await page.waitForLoadState("networkidle");

            verified = await page
              .getByRole("checkbox", {
                name: "Student may Read Term",
                exact: true,
              })
              .isChecked();
          }
        } catch {
          verified = false;
        }

        if (!verified) {
          await restoreAttempt(attempt + 1);
        }
      };

      await restoreAttempt(0);

      await gotoSettled(page, "/admin/permissions?group=term");
      await page.waitForLoadState("networkidle");
      await expect(
        page.getByRole("checkbox", {
          name: "Student may Read Term",
          exact: true,
        })
      ).toBeChecked();
    }
  });

  test("reports filters apply through the URL and the OJT export downloads", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/reports");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: "Reports", exact: true })
    ).toBeVisible();

    await page.getByRole("combobox", { name: "Term", exact: true }).click();
    await page
      .getByRole("option", { name: /E2E Term 2026-2027 First/u })
      .click();
    await page.waitForURL(
      (url) => url.searchParams.get("term") === E2E_TERM_CODE
    );
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("term")).toBe(E2E_TERM_CODE);
    await expect(
      page.getByRole("combobox", {
        name: `Term: ${E2E_TERM_CODE} · E2E Term 2026-2027 First`,
        exact: true,
      })
    ).toHaveAttribute(
      "aria-label",
      `Term: ${E2E_TERM_CODE} · E2E Term 2026-2027 First`
    );

    await page.getByRole("combobox", { name: "Program", exact: true }).click();
    await page
      .getByRole("option", {
        name: /Bachelor of Science in Civil Engineering/u,
      })
      .click();
    await page.waitForURL((url) => url.searchParams.get("program") === "bsce");
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("program")).toBe("bsce");
    await expect(
      page.getByRole("combobox", {
        name: "Program: bsce · Bachelor of Science in Civil Engineering",
        exact: true,
      })
    ).toHaveAttribute(
      "aria-label",
      "Program: bsce · Bachelor of Science in Civil Engineering"
    );

    await chooseOption(page, "Status", "Active");
    await page.waitForURL((url) => url.searchParams.get("status") === "active");
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("status")).toBe("active");
    await expect(
      page.getByRole("combobox", { name: "Status: Active", exact: true })
    ).toHaveAttribute("aria-label", "Status: Active");

    const exportLink = page.getByRole("link", {
      name: "Export OJT totals CSV",
      exact: true,
    });

    const exportHref = await exportLink.getAttribute("href");

    expect(exportHref === null).toBe(false);

    const response = await page.context().request.get(exportHref ?? "");

    expect(response.ok()).toBe(true);
    expect(response.headers()["content-type"]).toBe("text/csv; charset=utf-8");
    expect(response.url()).toContain("/admin/reports/export");

    const downloadPromise = page.waitForEvent("download");

    await exportLink.click();

    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(
      /^ojt-aggregate-\d{4}-\d{2}-\d{2}-active\.csv$/u
    );

    const downloadPath = await download.path();

    expect(downloadPath === null).toBe(false);

    const csvText = await readFile(downloadPath ?? "", "utf-8");

    expect(
      csvText.startsWith(
        "Scope,Code,Placements,Active,Completed,Ended,Recorded minutes,Target minutes"
      )
    ).toBe(true);
    expect(new URL(page.url()).pathname).toBe("/admin/reports");
  });

  test("report detail filter applies and the CSV export downloads", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/reports");
    await page.waitForLoadState("networkidle");

    await page.getByRole("link", { name: /^Student progress/u }).click();
    await page.waitForURL("**/admin/reports/student-progress");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: "Student progress", exact: true })
    ).toBeVisible();

    await chooseOption(page, "Status", "Active");
    await page.waitForURL((url) => url.searchParams.get("status") === "active");
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).searchParams.get("status")).toBe("active");
    await expect(
      page.getByRole("combobox", { name: "Status: Active", exact: true })
    ).toHaveAttribute("aria-label", "Status: Active");

    const exportLink = page.getByRole("link", {
      name: "Export CSV",
      exact: true,
    });

    const exportHref = await exportLink.getAttribute("href");

    expect(exportHref === null).toBe(false);

    const response = await page.context().request.get(exportHref ?? "");

    expect(response.ok()).toBe(true);
    expect(response.headers()["content-type"]).toBe("text/csv; charset=utf-8");
    expect(response.url()).toContain("/admin/reports/student-progress/export");

    const downloadPromise = page.waitForEvent("download");

    await exportLink.click();

    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(
      /^student-progress-\d{4}-\d{2}-\d{2}\.csv$/u
    );

    const downloadPath = await download.path();

    expect(downloadPath === null).toBe(false);

    const csvText = await readFile(downloadPath ?? "", "utf-8");

    expect(
      csvText.startsWith(
        "Student ID,Name,Program,Section course,Company,Start,End,Approved hours,Course hours,Remaining hours,Evaluation,Completion"
      )
    ).toBe(true);
    expect(new URL(page.url()).pathname).toBe(
      "/admin/reports/student-progress"
    );
  });
});
