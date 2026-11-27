/**
 * The Student Home next action. Ticket #31.
 *
 * The Home reads the latest folder status and shows one status and one action.
 * The file writes its own students, so the shared seed stays as it is.
 * The phone, keyboard, contrast, and recovery checks sit beside the journeys.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { artifactsDir, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { fixtures } from "./fixtures";
import { expectHeading } from "./journeys";
import { actAs, studentEmail } from "./session";
import {
  closeHomeDatabase,
  createHomeStudent,
  homeFolders,
  nextHomeStudentNumber,
  returnedReason,
} from "./student-home-rows";
import type { HomeFolder } from "./student-home-rows";

const students = new Map<HomeFolder, string>();

test.beforeAll(async () => {
  const firstStudentNumber = await nextHomeStudentNumber();
  await Promise.all(
    homeFolders.map(async (folder, index) => {
      const row = await createHomeStudent(folder, firstStudentNumber + index);
      students.set(folder, row.email);
    })
  );
});

test.afterAll(async () => {
  await closeHomeDatabase();
});

const emailFor = (folder: HomeFolder): string => {
  const email = students.get(folder);
  if (!email) {
    throw new Error(`No student for ${folder}.`);
  }
  return email;
};

/** The next action panel. The label names the one job of this panel. */
const nextAction = (page: Page) =>
  page.getByRole("region", { name: "Next action" });

/** One sRGB channel, as the WCAG relative luminance states it. */
const linearChannel = (part: number): number => {
  const ratio = part / 255;
  return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
};

/** The WCAG relative luminance of one CSS color. */
const luminanceOf = (color: string): number => {
  const [red = 0, green = 0, blue = 0] =
    color
      .match(/[\d.]+/gu)
      ?.slice(0, 3)
      .map(Number) ?? [];
  return (
    0.2126 * linearChannel(red) +
    0.7152 * linearChannel(green) +
    0.0722 * linearChannel(blue)
  );
};

/** The contrast of the text against its own fill, as WCAG states it. */
const contrastRatio = (text: string, fill: string): number => {
  const [bright, dark] = [luminanceOf(text), luminanceOf(fill)].toSorted(
    (left, right) => right - left
  );
  return ((bright ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
};

/** Read the text and fill colors of one element. */
const colorsOf = (page: Page, name: string) =>
  page
    .getByText(name, { exact: true })
    .first()
    .evaluate((node) => {
      const style = getComputedStyle(node);
      return { fill: style.backgroundColor, text: style.color };
    });

/**
 * Rename one folder column, so the status read fails for every request.
 * The rename runs only when the column that the last call left is there.
 */
const renameClearanceStatus = (from: string, to: string): void => {
  execFileSync(
    "psql",
    [
      guardE2eDatabase(e2eDatabaseUrl()),
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      `DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'placement_clearance' AND column_name = '${from}'
  ) THEN
    ALTER TABLE "placement_clearance" RENAME COLUMN "${from}" TO "${to}";
  END IF;
END $$;`,
    ],
    { stdio: "pipe" }
  );
};

const hideClearanceStatus = (): void =>
  renameClearanceStatus("status", "status_hidden");
const showClearanceStatus = (): void =>
  renameClearanceStatus("status_hidden", "status");

test.describe("the student next action", () => {
  test("the due folder opens in one tap", async ({ page }) => {
    await actAs(page, emailFor("due"));
    await page.goto("/student");
    await expectHeading(page, "Your OJT record");

    const panel = nextAction(page);
    await expect(panel.getByText("Due", { exact: true })).toBeVisible();
    await expect(
      panel.getByRole("heading", { name: "Send the initial folder" })
    ).toBeVisible();

    // One tap opens the folder that the student must send.
    await panel.getByRole("link", { name: "Open the initial folder" }).click();
    await expect(page).toHaveURL(/\/student\/placement$/u);
    await expectHeading(page, "Initial folder");
  });

  test("the folder with the adviser names the next actor", async ({ page }) => {
    await actAs(page, emailFor("with_adviser"));
    await page.goto("/student");

    const panel = nextAction(page);
    await expect(
      panel.getByText("With adviser", { exact: true })
    ).toBeVisible();
    // The next actor is a named person, not an unnamed queue.
    await expect(panel).toContainText("Elena Ramos");
    await expect(panel).toContainText("Wait for the decision");
    // The student cannot send now, so the panel offers no folder action.
    await expect(
      panel.getByRole("link", { name: "Open the initial folder" })
    ).toHaveCount(0);
  });

  test("the returned folder shows the reason and the full set", async ({
    page,
  }) => {
    await actAs(page, emailFor("returned"));
    await page.goto("/student");

    const panel = nextAction(page);
    await expect(panel.getByText("Returned", { exact: true })).toBeVisible();
    await expect(panel).toContainText(returnedReason);
    await expect(
      panel.getByRole("heading", { name: "Correct the initial folder" })
    ).toBeVisible();

    await panel.getByRole("link", { name: "Open the initial folder" }).click();
    await expect(page).toHaveURL(/\/student\/placement$/u);
  });

  test("the cleared folder starts the weekly work", async ({ page }) => {
    await actAs(page, emailFor("cleared"));
    await page.goto("/student");

    const panel = nextAction(page);
    await expect(panel.getByText("Cleared", { exact: true })).toBeVisible();
    await expect(
      panel.getByRole("heading", { name: "Report your week" })
    ).toBeVisible();

    await panel.getByRole("link", { name: "Open weekly reports" }).click();
    await expect(page).toHaveURL(/\/student\/war$/u);
  });

  test("the accepted report states that OJT is complete", async ({ page }) => {
    await actAs(page, emailFor("complete"));
    await page.goto("/student");

    const panel = nextAction(page);
    await expect(panel.getByText("Complete", { exact: true })).toBeVisible();
    await expect(
      panel.getByRole("heading", { name: "OJT is complete" })
    ).toBeVisible();
    // The next action is the record, not another folder.
    await expect(
      panel.getByRole("link", { name: "Open the initial folder" })
    ).toHaveCount(0);
    await expect(
      panel.getByRole("link", { name: "Open OJT records" })
    ).toBeVisible();
  });

  test("a failed status read offers a retry and no new folder", async ({
    page,
  }) => {
    await actAs(page, emailFor("due"));
    hideClearanceStatus();

    try {
      await page.goto("/student");
      const panel = nextAction(page);
      await expect(panel).toContainText("The folder status did not load");
      // A failed read must not look like an empty folder.
      await expect(
        page.getByRole("link", { name: "Open the initial folder" })
      ).toHaveCount(0);

      const retry = panel.getByRole("button", { name: "Retry" });
      await expect(retry).toBeVisible();

      // The read answers again, and the retry shows the true state.
      showClearanceStatus();
      await retry.click();
      await expect(panel.getByText("Due", { exact: true })).toBeVisible();
      await expect(
        panel.getByRole("link", { name: "Open the initial folder" })
      ).toBeVisible();
    } finally {
      showClearanceStatus();
    }
  });

  test("the next action fits a 320 pixel phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await actAs(page, emailFor("due"));
    await page.goto("/student");

    const send = nextAction(page).getByRole("link", {
      name: "Open the initial folder",
    });
    await expect(send).toBeInViewport();

    // The main control holds the 44 by 44 CSS pixel target.
    const box = await send.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

    // The page reflows at 320 pixels and asks for no sideways scroll.
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth
    );
    expect(width).toBeLessThanOrEqual(320);
  });

  test("the keyboard reaches the one action and shows focus", async ({
    page,
  }) => {
    await actAs(page, emailFor("due"));
    await page.goto("/student");

    const link = nextAction(page).getByRole("link", {
      name: "Open the initial folder",
    });
    await link.focus();
    await expect(link).toBeFocused();

    const ring = await link.evaluate((node) => {
      const style = getComputedStyle(node);
      return { outline: style.outlineStyle, shadow: style.boxShadow };
    });
    expect(ring.outline !== "none" || ring.shadow !== "none").toBe(true);

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/student\/placement$/u);
  });

  test("the status word keeps WCAG AA contrast in both themes", async ({
    page,
  }) => {
    await actAs(page, emailFor("due"));
    await page.goto("/student");
    await expect(
      nextAction(page).getByText("Due", { exact: true })
    ).toBeVisible();

    const light = await colorsOf(page, "Due");
    expect(contrastRatio(light.text, light.fill)).toBeGreaterThanOrEqual(4.5);

    // The dark theme starts before the first paint, so no color moves.
    await page.addInitScript(() => {
      document.documentElement.classList.add("dark");
    });
    await page.reload();
    await expect(
      nextAction(page).getByText("Due", { exact: true })
    ).toBeVisible();
    const dark = await colorsOf(page, "Due");
    expect(contrastRatio(dark.text, dark.fill)).toBeGreaterThanOrEqual(4.5);
  });

  test("the seeded student still reads one folder state", async ({ page }) => {
    await actAs(page, studentEmail);
    await page.goto("/student");
    await expectHeading(page, "Your OJT record");
    await expect(page.getByText(fixtures().company.name).first()).toBeVisible();
    await expect(
      nextAction(page).getByText("Cleared", { exact: true })
    ).toBeVisible();
  });
});

/**
 * The PR screenshots. Set HOME_SHOTS=1 to write one image for each state.
 * The test suite skips this block on a normal run.
 *
 * The capture waits for the page heading, so the same block also captures the
 * screen from before this ticket. That gives one before and after pair.
 */
test.describe("the Home states for the pull request", () => {
  test.skip(
    !process.env["HOME_SHOTS"],
    "Set HOME_SHOTS=1 to write the screenshots."
  );

  for (const folder of homeFolders) {
    test(`the ${folder} state`, async ({ page }) => {
      await actAs(page, emailFor(folder));
      // The whole Home fits, so one image holds every state difference.
      await page.setViewportSize({ width: 390, height: 1500 });
      await page.goto("/student");
      await expectHeading(page, "Your OJT record");
      await page.screenshot({
        fullPage: true,
        path: path.join(artifactsDir, "student-home", `${folder}.png`),
      });
    });
  }

  test("the due state on a desktop screen", async ({ page }) => {
    await actAs(page, emailFor("due"));
    await page.setViewportSize({ width: 1280, height: 1400 });
    await page.goto("/student");
    await expectHeading(page, "Your OJT record");
    await page.screenshot({
      fullPage: true,
      path: path.join(artifactsDir, "student-home", "due-desktop.png"),
    });
  });

  test("the failed status read", async ({ page }) => {
    await actAs(page, emailFor("due"));
    await page.setViewportSize({ width: 390, height: 1500 });
    hideClearanceStatus();
    try {
      await page.goto("/student");
      await expectHeading(page, "Your OJT record");
      await page.screenshot({
        fullPage: true,
        path: path.join(artifactsDir, "student-home", "status-failed.png"),
      });
    } finally {
      showClearanceStatus();
    }
  });
});
