/**
 * Issue #38. The OJT Adviser finds every waiting case in one review queue.
 * The queue holds the initial folders, the signed WARs, and the Narrative
 * Reports of the assigned students. The filter, the row, and the focus stay
 * the same after the adviser opens a case.
 *
 * The run reads the seeded rows. Ana holds one folder, Maria Clara holds one
 * signed week and one Narrative Report, Rico holds a week and a report, and
 * Bea holds a returned report with its second revision.
 */
import { execFileSync } from "node:child_process";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expectHeading } from "./journeys";
import { actAs, studentEmail } from "./session";

const adviser = "e2e.adviser@lcc.edu.ph";
/** Mark holds the adviser role and no student, so his queue is empty. */
const secondAdviser = "e2e.mark@lcc.edu.ph";

/** Run one statement on the guarded e2e database only. */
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

/** Take one table away so the folder read fails, then put it back. */
const withBrokenFolders = async <T>(run: () => Promise<T>): Promise<T> => {
  psql(
    "ALTER TABLE clearance_submission RENAME TO clearance_submission_issue38"
  );
  try {
    return await run();
  } finally {
    psql(
      "ALTER TABLE clearance_submission_issue38 RENAME TO clearance_submission"
    );
  }
};

const rows = (page: Page) => page.locator("[data-review-row]");

/**
 * The WCAG contrast ratio of one text colour on its own fill. The computed
 * colours arrive as `rgb()` text, so the ratio needs no browser API.
 */
const channel = (value: number): number => {
  const part = value / 255;
  return part <= 0.0393 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
};

const luminance = (text: string): number => {
  const parts = (text.match(/[\d.]+/gu) ?? []).map(Number);
  const [r = 0, g = 0, b = 0] = parts
    .slice(0, 3)
    .map((value) => channel(value));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrastRatio = (ink: string, fill: string): number => {
  const first = luminance(ink);
  const second = luminance(fill);
  const [light, dark] = first > second ? [first, second] : [second, first];
  return (light + 0.05) / (dark + 0.05);
};

const countOf = async (page: Page, label: string): Promise<number> => {
  const text = await page
    .getByRole("link", { name: new RegExp(`^${label}`, "u") })
    .locator("[data-review-count]")
    .textContent();
  return Number(text);
};

test("the adviser home leads to the one review queue", async ({ page }) => {
  await actAs(page, adviser);
  await page.goto("/adviser");
  await expectHeading(page, "Adviser work");

  // Home names one next action, and it opens the review queue.
  await page.getByRole("link", { name: "Open the review queue" }).click();
  await expect(page).toHaveURL(/\/adviser\/reviews$/u);
  await expectHeading(page, "Review queue");
  await expect(
    page
      .getByRole("navigation", { name: "OJT Adviser navigation" })
      .getByRole("link", {
        name: "Reviews",
      })
  ).toBeVisible();
});

test("the queue holds the three kinds of waiting work in the adviser scope", async ({
  page,
}) => {
  await actAs(page, adviser);
  await page.goto("/adviser/reviews");
  await expectHeading(page, "Review queue");

  // Every kind waits here, so the adviser does not search three screens.
  const folderRow = rows(page).filter({ hasText: "Ana Liza Reyes" });
  await expect(folderRow).toHaveCount(1);
  await expect(folderRow).toContainText("Northwind Systems Inc.");
  await expect(folderRow).toContainText("Waiting for the adviser");

  const weekRow = rows(page).filter({ hasText: "Maria Clara Santos" }).filter({
    hasText: "Week 2",
  });
  await expect(weekRow).toHaveCount(1);
  await expect(weekRow).toContainText("In review");

  const reportRow = rows(page).filter({ hasText: "Bea Navarro" });
  await expect(reportRow).toHaveCount(1);
  await expect(reportRow).toContainText("Revision 2");

  // The counts agree with the rows, so a filter cannot hide work unseen.
  const listed = await rows(page).count();
  expect(await countOf(page, "All work")).toBe(listed);
  const perKind =
    (await countOf(page, "Initial folders")) +
    (await countOf(page, "Signed WARs")) +
    (await countOf(page, "Narrative Reports"));
  expect(perKind).toBe(listed);
  await expect(page.getByRole("link", { name: /^All work/u })).toHaveAttribute(
    "aria-current",
    "page"
  );

  // Another adviser holds no student, so the queue stays empty for him.
  await actAs(page, secondAdviser);
  await page.goto("/adviser/reviews");
  await expectHeading(page, "Review queue");
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByText("No work waits for you.")).toBeVisible();
});

/**
 * One browser holds a private query cache for the active actor. A session
 * change must drop that cache, so the next identity never sees another
 * adviser's rows and a student never sees an adviser screen.
 */
test("a session change clears the private queue in the same browser", async ({
  page,
}) => {
  await actAs(page, adviser);
  await page.goto("/adviser/reviews");
  await expectHeading(page, "Review queue");
  await expect(rows(page).filter({ hasText: "Ana Liza Reyes" })).toHaveCount(1);

  // Only the session cookie changes. The browser and the page stay the same.
  await actAs(page, secondAdviser);
  await page.goto("/adviser/reviews");
  await expectHeading(page, "Review queue");
  await expect(rows(page).filter({ hasText: "Ana Liza Reyes" })).toHaveCount(0);
  await expect(rows(page)).toHaveCount(0);

  // The adviser screen is closed to a student, even after a warm adviser read.
  await actAs(page, studentEmail);
  const forbidden = await page.goto("/adviser/reviews");
  expect(forbidden?.status()).toBe(403);
  await expect(rows(page)).toHaveCount(0);
});

test("a filter narrows the queue and keeps the totals", async ({ page }) => {
  await actAs(page, adviser);
  await page.goto("/adviser/reviews");

  const folders = await countOf(page, "Initial folders");
  const weeks = await countOf(page, "Signed WARs");
  const reports = await countOf(page, "Narrative Reports");

  await page.getByRole("link", { name: /^Initial folders/u }).click();
  await expect(page).toHaveURL(/kind=folders/u);
  await expect(
    page.getByRole("link", { name: /^Initial folders/u })
  ).toHaveAttribute("aria-current", "page");
  await expect(rows(page)).toHaveCount(folders);
  await expect(rows(page).first()).toContainText("Ana Liza Reyes");

  await page.getByRole("link", { name: /^Signed WARs/u }).click();
  await expect(page).toHaveURL(/kind=war/u);
  await expect(rows(page)).toHaveCount(weeks);
  await expect(rows(page).first()).toContainText("Week 2");

  await page.getByRole("link", { name: /^Narrative Reports/u }).click();
  await expect(page).toHaveURL(/kind=narratives/u);
  await expect(rows(page)).toHaveCount(reports);
  // Every row is a Narrative Report, and Bea's second revision waits here.
  const beaRow = rows(page).filter({ hasText: "Bea Navarro" });
  await expect(beaRow).toHaveCount(1);
  await expect(beaRow).toContainText("Revision 2");

  // The search reads the student name and the host name.
  await page.getByLabel("Search by student or company").fill("northwind");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/q=northwind/u);
  await expect(rows(page)).toHaveCount(reports);

  // The search text that matches nothing names the filter, not an empty queue.
  await page.getByLabel("Search by student or company").fill("nobody here");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/q=nobody\+here/u);
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByText("No case matches this filter.")).toBeVisible();

  // The kind survives the search, and the totals do not move.
  await expect(
    page.getByRole("link", { name: /^Narrative Reports/u })
  ).toHaveAttribute("aria-current", "page");
  expect(await countOf(page, "All work")).toBe(folders + weeks + reports);
  await page.getByRole("link", { name: "Clear the filter" }).click();
  await expect(page).toHaveURL(/\/adviser\/reviews$/u);
  await expect(rows(page)).toHaveCount(folders + weeks + reports);
});

test("a case returns to the same filter, the same row, and the focus", async ({
  page,
}) => {
  await actAs(page, adviser);
  await page.goto("/adviser/reviews?kind=war");

  const row = rows(page).filter({ hasText: "Maria Clara Santos" });
  const focusId = (await row.getAttribute("id")) ?? "";
  expect(focusId).toMatch(/^review-war-/u);
  await row.getByRole("link", { name: "Open the signed report" }).click();
  await expectHeading(page, "Review the signed report");

  // The case screen offers the way back, not a generic queue.
  await page.getByRole("link", { name: "Back to the review queue" }).click();
  await expect(page).toHaveURL(new RegExp(`kind=war#${focusId}$`, "u"));
  await expect(
    page.getByRole("link", { name: /^Signed WARs/u })
  ).toHaveAttribute("aria-current", "page");

  // The adviser lands on the row that they left, with the focus on it.
  const returned = page.locator(`#${focusId}`);
  await expect(returned).toBeFocused();
  await expect(returned).toBeInViewport();
});

test("an empty queue, a filter with no match, and a failed read differ", async ({
  page,
}) => {
  await actAs(page, adviser);
  await page.goto("/adviser/reviews");

  // A search with no match names the filter, not an empty queue.
  await page.getByLabel("Search by student or company").fill("nobody here");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No case matches this filter.")).toBeVisible();
  await expect(page.getByText("No work waits for you.")).toHaveCount(0);

  // A failed read names the list that did not answer and offers a retry.
  await withBrokenFolders(async () => {
    await page.goto("/adviser/reviews");
    await expect(
      page.getByText("The initial folders are not available.")
    ).toBeVisible();
    await expect(page.getByText("No work waits for you.")).toHaveCount(0);
    // The lists that did answer keep their rows.
    await expect(rows(page).filter({ hasText: "Bea Navarro" })).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Try again" })).toBeVisible();
  });

  // The retry reads the restored list, so the queue is whole again.
  await page.getByRole("link", { name: "Try again" }).click();
  await expect(
    page.getByText("The initial folders are not available.")
  ).toHaveCount(0);
  await expect(rows(page).filter({ hasText: "Ana Liza Reyes" })).toHaveCount(1);

  // The empty queue of another adviser states its own case.
  await actAs(page, secondAdviser);
  await page.goto("/adviser/reviews");
  await expect(page.getByText("No work waits for you.")).toBeVisible();
  await expect(
    page.getByText(
      "A folder, a signed week, or a report appears here when a student sends it."
    )
  ).toBeVisible();
});

test("the scoped queue read is not repeated on first render or on a filter", async ({
  page,
}) => {
  const reads: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path === "/adviser/reviews/queue") {
      reads.push(request.url());
    }
  });

  await actAs(page, adviser);
  await page.goto("/adviser/reviews");
  await expectHeading(page, "Review queue");

  // `load` seeds the query. A fresh entry does not fetch the same queue again.
  expect(reads).toHaveLength(0);
  const listed = await rows(page).count();

  // A filter is a view of the one queue. It changes the URL and the visible
  // rows, but it does not run the queue read a second time.
  await page.getByRole("link", { name: /^Initial folders/u }).click();
  await expect(page).toHaveURL(/kind=folders/u);
  await expect(rows(page)).toHaveCount(await countOf(page, "Initial folders"));
  expect(reads).toHaveLength(0);

  await page.getByRole("link", { name: "Clear the filter" }).click();
  await expect(rows(page)).toHaveCount(listed);
  expect(reads).toHaveLength(0);

  // The private refresh checks the scope on every request.
  const wrongScope = await page.request.get(
    `${new URL(page.url()).origin}/adviser/reviews/queue?assignment=another-assignment`
  );
  expect(wrongScope.status()).toBe(403);
  expect(await wrongScope.text()).toContain("The active role changed.");
});

test("the queue fits a phone and works from the keyboard", async ({ page }) => {
  await actAs(page, adviser);
  await page.setViewportSize({ height: 800, width: 320 });
  await page.goto("/adviser/reviews");
  await expectHeading(page, "Review queue");

  // One column fits a 320 CSS pixel screen.
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    )
  ).toBe(false);

  // The keyboard walks the four filters in order, then the search field.
  await page.getByRole("link", { name: /^All work/u }).focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: /^Initial folders/u })
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Search by student or company")).toBeFocused();

  // The keyboard focus is visible on the current filter.
  await page.getByRole("link", { name: /^All work/u }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("link", { name: /^All work/u })).toBeFocused();
  const ring = await page.evaluate(() => {
    const styles = getComputedStyle(
      document.querySelector(
        'nav[aria-label="Filter the review queue"] a[aria-current="page"]'
      ) as Element
    );
    return `${styles.outlineStyle}${styles.boxShadow}`;
  });
  expect(ring).not.toBe("nonenone");

  // The active filter text meets the AA contrast ratio on its own fill.
  const colours = await page.evaluate(() => {
    const node = document.querySelector(
      'nav[aria-label="Filter the review queue"] a[aria-current="page"]'
    ) as Element;
    const styles = getComputedStyle(node);
    return { fill: styles.backgroundColor, ink: styles.color };
  });
  expect(contrastRatio(colours.ink, colours.fill)).toBeGreaterThanOrEqual(4.5);

  // The search still works on the small screen.
  await page.getByLabel("Search by student or company").fill("bea");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/q=bea/u);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Bea Navarro");
});
