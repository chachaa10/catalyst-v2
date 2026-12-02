/**
 * The Admin records journey. Ticket #43.
 *
 * The report names the term and every filter in force, tells a filter with no
 * row apart from a failed read, and holds no link to private student work. The
 * archive, the audit trail, and the privacy requests stay one step from the
 * report and keep the existing permissions.
 *
 * The failed read hides one column, so the write to the database is undone in
 * a finally block. The file writes no row of its own, because the journey reads
 * the seeded school records.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { textContrast } from "./contrast";
import { e2eDatabaseUrl, guardE2eDatabase, repositoryRoot } from "./env";
import { fixtures } from "./fixtures";
import { expectHeading, expectShell } from "./journeys";
import { actAs, adviserEmail } from "./session";

/** The report totals. A failed read must not fill this region. */
const totalsRegion = (page: Page) =>
  page.getByRole("region", { name: "OJT totals" });

/** The report data region. */
const reportPath = "/admin/reports";

const termLabel = () =>
  `${fixtures().term.code.toUpperCase()} · ${fixtures().term.name}`;

const secondProgramLabel = "BSIS · BS Information Systems";

const firstProgramLabel = () => {
  const code = "bscs";
  return `${code.toUpperCase()} · BS Computer Science`;
};

const psql = (statement: string): void => {
  execFileSync(
    "psql",
    [
      guardE2eDatabase(e2eDatabaseUrl()),
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      statement,
    ],
    { stdio: "pipe" }
  );
};

/**
 * Rename the placement state column, so the totals read fails for every
 * request. The rename runs only when the column that the last call left is
 * there, so a second call changes nothing.
 */
const renamePlacementStatus = (from: string, to: string): void => {
  psql(`DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'placement' AND column_name = '${from}'
  ) THEN
    ALTER TABLE "placement" RENAME COLUMN "${from}" TO "${to}";
  END IF;
END $$;`);
};

const hidePlacementStatus = (): void =>
  renamePlacementStatus("status", "status_hidden");
const showPlacementStatus = (): void =>
  renamePlacementStatus("status_hidden", "status");

const alertTitle = (page: Page) =>
  page.getByRole("alert").locator('[data-slot="alert-title"]');

/** The value of one option in a filter select, found by its label. */
const optionValue = async (page: Page, label: string): Promise<string> => {
  const option = page
    .locator("select option")
    .filter({ hasText: label })
    .first();
  const value = await option.getAttribute("value");
  expect(value, `the filter value for ${label}`).toBeTruthy();
  return value ?? "";
};

test.describe("the Admin report", () => {
  test("names the term and every filter in force", async ({ page }) => {
    await page.goto(reportPath);
    await expectHeading(page, "OJT report");

    const programId = await optionValue(page, firstProgramLabel());
    const query = new URLSearchParams({
      program: programId,
      status: "active",
      term: fixtures().term.id,
    });
    const program = page.getByRole("combobox", {
      name: "Program",
      exact: true,
    });
    await program.selectOption(programId);
    await page
      .getByLabel("Term", { exact: true })
      .selectOption(fixtures().term.id);
    await page.getByLabel("OJT status").selectOption("active");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL((url) =>
      [...query].every(([key, value]) => url.searchParams.get(key) === value)
    );
    await page.reload();
    await expect(program).toHaveValue(programId);
    await expect(page.getByLabel("Term", { exact: true })).toHaveValue(
      fixtures().term.id
    );
    await expect(page.getByLabel("OJT status")).toHaveValue("active");

    // The totals name the applied filters, not just the selected options.
    const totals = totalsRegion(page);
    await expect(totals).toContainText(
      `${termLabel()} · ${firstProgramLabel()} · Active`
    );
  });

  test("a stale filter value falls back to every term", async ({ page }) => {
    await page.goto(`${reportPath}?term=no-such-term&status=unknown`);
    await expectHeading(page, "OJT report");

    // The screen names what it read, so a stale link cannot mislead.
    await expect(totalsRegion(page)).toContainText(
      "All terms · All programs · All statuses"
    );
  });

  test("holds no link to private student work", async ({ page }) => {
    await page.goto(reportPath);
    await expectHeading(page, "OJT report");

    const totals = totalsRegion(page);
    await expect(totals).toBeVisible();

    // A total is a count. It never opens a student row or a folder.
    const hrefs = await totals
      .getByRole("link")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("href") ?? "")
      );
    expect(hrefs, "no link out of the totals").toEqual([]);

    // The CSV holds the same totals, and no student identity.
    const download = page.getByRole("link", { name: "Download CSV" });
    const href = await download.getAttribute("href");
    expect(href, "the CSV link").toBeTruthy();

    const csv = await page.request.get(href ?? "");
    expect(csv.ok(), "the CSV read").toBe(true);
    const body = await csv.text();
    expect(body).toContain("Recorded minutes");
    expect(body).not.toContain(fixtures().student.studentId);
    expect(body).not.toContain(fixtures().student.name);
  });

  test("a filter with no placement shows missing data, not a failed read", async ({
    page,
  }) => {
    await page.goto(reportPath);
    await expectHeading(page, "OJT report");
    const programId = await optionValue(page, secondProgramLabel);

    await page.goto(`${reportPath}?program=${programId}`);
    await expectHeading(page, "OJT report");

    // The read answered. The filter holds no placement, and the screen says so.
    await expect(totalsRegion(page)).toContainText(secondProgramLabel);
    await expect(page.getByText("No matching placements")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Download CSV" })).toHaveCount(
      0
    );

    // The CSV of the same filter holds one total row and no placement row.
    const csv = await page.request.get(
      `${reportPath}/export?program=${programId}`
    );
    expect(csv.ok()).toBe(true);
    expect(await csv.text()).toContain("Total,All programs,0,0,0,0,0");
  });
});

test.describe("a failed report read", () => {
  test("offers a retry and shows no false zero", async ({ page }) => {
    hidePlacementStatus();
    try {
      await page.goto(reportPath);

      // The failure is named, so nobody reads a zero as a real count.
      const alert = page.getByRole("alert");
      await expect(alert).toContainText("The report did not load");
      await expect(totalsRegion(page)).toHaveCount(0);
      await expect(page.getByText("No matching placements")).toHaveCount(0);
      await expect(
        page.getByRole("link", { name: "Download CSV" })
      ).toHaveCount(0);

      const retry = page.getByRole("link", { name: "Retry report" });
      await expect(retry).toBeVisible();

      // The read answers again, and the retry shows the true totals.
      showPlacementStatus();
      await retry.click();
      await expectHeading(page, "OJT report");
      await expect(page.getByRole("alert")).toHaveCount(0);
      await expect(totalsRegion(page)).toContainText("Recorded hours");
    } finally {
      showPlacementStatus();
    }
  });

  test("the retry holds keyboard focus and a visible ring", async ({
    page,
  }) => {
    hidePlacementStatus();
    try {
      await page.goto(reportPath);
      const retry = page.getByRole("link", { name: "Retry report" });
      await expect(retry).toBeVisible();
      await retry.focus();
      await expect(retry).toBeFocused();

      const ring = await retry.evaluate((node) => {
        const style = getComputedStyle(node);
        return { outline: style.outlineStyle, shadow: style.boxShadow };
      });
      expect(ring.outline !== "none" || ring.shadow !== "none").toBe(true);

      // Enter runs the same read again, without a pointer.
      showPlacementStatus();
      await page.keyboard.press("Enter");
      await expect(totalsRegion(page)).toBeVisible();
    } finally {
      showPlacementStatus();
    }
  });

  test("the failure message keeps WCAG AA contrast in both themes", async ({
    page,
  }) => {
    hidePlacementStatus();
    try {
      await page.goto(reportPath);
      await expect(page.getByRole("alert")).toContainText(
        "The report did not load"
      );

      expect(await textContrast(alertTitle(page))).toBeGreaterThanOrEqual(4.5);

      await page.emulateMedia({ colorScheme: "dark" });
      await page.reload();
      await expect(page.locator("html")).toHaveClass(/\bdark\b/u);
      await expect(page.getByRole("alert")).toContainText(
        "The report did not load"
      );
      expect(await textContrast(alertTitle(page))).toBeGreaterThanOrEqual(4.5);
    } finally {
      showPlacementStatus();
    }
  });

  test("the report fits a 320 pixel phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(`${reportPath}?term=${fixtures().term.id}`);
    await expectHeading(page, "OJT report");

    // The term stays readable on one column.
    await expect(totalsRegion(page)).toContainText(termLabel());

    // The main export holds the 44 by 44 CSS pixel target.
    const download = page.getByRole("link", { name: "Download CSV" });
    await expect(download).toBeInViewport();
    const box = await download.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

    // The page reflows at 320 pixels and asks for no sideways scroll.
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth
    );
    expect(width).toBeLessThanOrEqual(320);

    // The recovery control holds the same target on the same phone.
    hidePlacementStatus();
    try {
      await page.goto(reportPath);
      const retry = page.getByRole("link", { name: "Retry report" });
      await expect(retry).toBeInViewport();
      const retryBox = await retry.boundingBox();
      expect(retryBox?.height ?? 0).toBeGreaterThanOrEqual(44);

      const failedWidth = await page.evaluate(
        () => document.documentElement.scrollWidth
      );
      expect(failedWidth).toBeLessThanOrEqual(320);
    } finally {
      showPlacementStatus();
    }
  });
});

test.describe("the retained records", () => {
  test("the archive, the audit trail, and the privacy requests stay one step away", async ({
    page,
  }) => {
    await page.goto(reportPath);
    await expectShell(page);

    // The Records destination holds the retained records of this role.
    const nav = page.getByRole("navigation", { name: "Admin navigation" });
    await expect(nav.getByRole("button", { name: "Records" })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    const records = nav.getByRole("list", { name: "Records" });
    await expect(
      records.getByRole("link", { name: "Audit trail" })
    ).toBeVisible();
    await expect(records.getByRole("link", { name: "Archive" })).toBeVisible();

    // A privacy request is one click from the report.
    await records.getByRole("link", { name: "Data requests" }).click();
    await expectHeading(page, "Data requests");
    await expectShell(page);
    await expect(page.getByRole("link", { name: "Audit trail" })).toBeVisible();
  });

  test("another role cannot open the retained records", async ({ page }) => {
    await actAs(page, adviserEmail);

    // The permission still decides the screen, not the navigation.
    const audit = await page.goto("/admin/audit");
    expect(audit?.status(), "/admin/audit is refused").toBe(403);

    const archive = await page.goto("/admin/archive");
    expect(archive?.status(), "/admin/archive is refused").toBe(403);
  });
});

test.describe("the Admin home action outcomes", () => {
  test("a side-effect-only action reports its result without a refetch", async ({
    page,
  }) => {
    const requests: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (
        url.pathname === "/admin/home" ||
        url.pathname.endsWith("__data.json")
      ) {
        requests.push(url.pathname);
      }
    });

    await page.goto("/admin");
    await expectHeading(page, "Home");
    expect(requests).toEqual([]);

    const run = page.getByRole("button", { name: "Run the daily jobs" });
    await run.focus();
    await expect(run).toBeFocused();
    const ring = await run.evaluate((node) => {
      const style = getComputedStyle(node);
      return { outline: style.outlineStyle, shadow: style.boxShadow };
    });
    expect(ring.outline !== "none" || ring.shadow !== "none").toBe(true);
    await run.press("Enter");

    await expect(
      page.getByText(/Expired \d+ offers and delivered \d+ notices/u)
    ).toBeVisible();
    // A side effect reports its own outcome. No queue or load data is refetched.
    expect(requests).toEqual([]);
  });

  test("a decision writes an audit row that the trail can read", async ({
    page,
  }) => {
    const { id } = fixtures().dataRequest;
    const restore = `UPDATE "data_subject_request" SET status = 'submitted', decision = NULL, "actionTaken" = NULL, "decidedById" = NULL, "decidedAt" = NULL WHERE id = '${id}';`;
    try {
      await page.goto("/admin/data-requests");
      await page.waitForLoadState("networkidle");
      await expectHeading(page, "Data requests");
      const row = page
        .getByRole("row")
        .filter({ hasText: fixtures().student.studentId });
      await row.getByRole("button", { name: /Decide the request/u }).click();
      await page.getByLabel("Action taken").fill("Sent a copy of the record.");
      await page.getByLabel("Reason").fill("The school answered the request.");
      await page.getByRole("button", { name: "Approve the request" }).click();
      await expect(
        page.getByText("Request approved. The student is told.")
      ).toBeVisible();

      await page.goto(`/admin/audit?targetType=data_request&targetId=${id}`);
      await expectHeading(page, "Audit trail");
      await expect(page.getByText("Data request decide").first()).toBeVisible();
      await expect(page.getByText("Done").first()).toBeVisible();
    } finally {
      psql(restore);
    }
  });
});

/**
 * The PR screenshots. Set ISSUE43_SHOTS=1 to write one image for each state.
 * Set ISSUE43_SHOTS_PREFIX to name the run, so the before and after pair of a
 * state sits side by side. A normal test run skips this block.
 *
 * The capture waits for a page frame, so the same block also reads the screen
 * from before this ticket. That gives one before and after pair per state.
 */
const evidenceDir = path.join(repositoryRoot, "tmp", "issue-43-evidence");

const capture = async (page: Page, name: string): Promise<void> => {
  mkdirSync(evidenceDir, { recursive: true });
  const prefix = process.env["ISSUE43_SHOTS_PREFIX"] ?? "after";
  await page.screenshot({
    fullPage: true,
    path: path.join(evidenceDir, `${prefix}-${name}.png`),
  });
};

const settled = async (page: Page): Promise<void> => {
  // The heading is the first frame of the page. The error page holds one too.
  await expect(page.locator("h1").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
};

test.describe("the records states for the pull request", () => {
  test.skip(
    !process.env["ISSUE43_SHOTS"],
    "Set ISSUE43_SHOTS=1 to write the screenshots."
  );

  test("the report with every filter open", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1100 });
    await page.goto(reportPath);
    await settled(page);
    await capture(page, "report-all-desktop");
  });

  test("the report with every filter open on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1400 });
    await page.goto(reportPath);
    await settled(page);
    await capture(page, "report-all-phone");
  });

  test("the report for one term", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1100 });
    await page.goto(`${reportPath}?term=${fixtures().term.id}`);
    await settled(page);
    await capture(page, "report-term-desktop");
  });

  test("the report for one term on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1400 });
    await page.goto(`${reportPath}?term=${fixtures().term.id}`);
    await settled(page);
    await capture(page, "report-term-phone");
  });

  test("the report for a filter with no row", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1100 });
    await page.goto(reportPath);
    await settled(page);
    const programId = await optionValue(page, secondProgramLabel);
    await page.goto(`${reportPath}?program=${programId}`);
    await settled(page);
    await capture(page, "report-empty-desktop");
  });

  test("the report for a filter with no row on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1400 });
    await page.goto(reportPath);
    await settled(page);
    const programId = await optionValue(page, secondProgramLabel);
    await page.goto(`${reportPath}?program=${programId}`);
    await settled(page);
    await capture(page, "report-empty-phone");
  });

  test("the report after a failed read", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1100 });
    hidePlacementStatus();
    try {
      await page.goto(reportPath);
      await settled(page);
      await capture(page, "report-failed-desktop");
    } finally {
      showPlacementStatus();
    }
  });

  test("the report after a failed read on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1400 });
    hidePlacementStatus();
    try {
      await page.goto(reportPath);
      await settled(page);
      await capture(page, "report-failed-phone");
    } finally {
      showPlacementStatus();
    }
  });
});
