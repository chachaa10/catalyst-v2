/**
 * Issue 41: an Admin finds the setup and the access exceptions, acts inside
 * the Admin role, and reads the roster checks before and after the commit.
 *
 * The journey also holds the phone, keyboard, contrast, and recovery checks.
 * The Admin never clears a folder, records hours, accepts a report, or decides a
 * company check on these screens.
 */
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { adminCredentials } from "./env";
import { fixtures } from "./fixtures";
import { expectHeading, expectShell } from "./journeys";
import { actAs } from "./session";

/** The nine column names of the roster template. */
const csvHeader =
  "studentId,firstName,middleName,surname,extensionName,yearLevel,program,sectionCourse,email";

/** One valid row, one repeated student ID, and one unknown program. */
const rosterCsv = [
  csvHeader,
  "20260041,Juan,Bautista,Cruz,,4,bscs,BSCS4A OJT,e2e.import41@lcc.edu.ph",
  "20260041,Juana,Bautista,Cruz,,4,bscs,BSCS4A OJT,e2e.import41b@lcc.edu.ph",
  "20260042,Luis,,Reyes,,4,zzzz,BSCS4A OJT,e2e.import42@lcc.edu.ph",
].join("\n");

/** A control keeps the 44 by 44 CSS pixel target that the spec asks for. */
const expectTouchTarget = async (
  locator: Locator,
  name: string
): Promise<void> => {
  const box = await locator.boundingBox();
  expect(
    box?.height ?? 0,
    `${name} keeps a 44 pixel height`
  ).toBeGreaterThanOrEqual(44);
  expect(
    box?.width ?? 0,
    `${name} keeps a 44 pixel width`
  ).toBeGreaterThanOrEqual(44);
};

/** The WCAG contrast ratio of an element's text against its nearest ground. */
const contrastRatio = (locator: Locator): Promise<number> =>
  locator.evaluate((element) => {
    // eslint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser
    const parse = (value: string): [number, number, number, number] => {
      const parts = value.match(/[\d.]+/gu)?.map(Number) ?? [];
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
    };
    // eslint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser
    const channel = (value: number): number => {
      const scaled = value / 255;
      return scaled <= 0.03928
        ? scaled / 12.92
        : ((scaled + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ([red, green, blue]: [number, number, number, number]) =>
      0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
    const ground = (node: Element | null): [number, number, number, number] => {
      let current = node;
      while (current) {
        const colour = parse(getComputedStyle(current).backgroundColor);
        if (colour[3] > 0) {
          return colour;
        }
        current = current.parentElement;
      }
      return [255, 255, 255, 1];
    };

    const text = parse(getComputedStyle(element).color);
    const background = ground(element);
    const lighter = Math.max(luminance(text), luminance(background));
    const darker = Math.min(luminance(text), luminance(background));
    return (lighter + 0.05) / (darker + 0.05);
  });

/** The next action panel on Admin Home. */
const nextActionCard = (page: Page): Locator => page.locator("#next-action");

/** The staff screen section that names the access exceptions. */
const accessSection = (page: Page): Locator =>
  page.locator("#access-exceptions");

/** The adviser and auditor decision controls that the Admin must not hold. */
const decisionControls =
  /clear the folder|accept the narrative|record the hours|decide the review|approve the company/iu;

/** Press Tab until the focused control holds the label. The count is bounded. */
const tabUntil = async (
  page: Page,
  label: string,
  left = 40
): Promise<boolean> => {
  if (left === 0) {
    return false;
  }
  await page.keyboard.press("Tab");
  const name = await page.evaluate(() => {
    const element = document.activeElement;
    return element?.textContent?.trim() ?? "";
  });
  return name === label ? true : tabUntil(page, label, left - 1);
};

/** Write one full page image to the ignored evidence folder. */
const capture = async (
  page: Page,
  screen: string,
  device: string,
  size: { height: number; width: number }
): Promise<void> => {
  const phase = process.env["EVIDENCE_PHASE"] ?? "after";
  await page.setViewportSize(size);
  await page.screenshot({
    fullPage: true,
    path: `tmp/issue-41-evidence/${phase}-${screen}-${device}.png`,
  });
};

const openImport = async (page: Page): Promise<void> => {
  await page.goto("/admin/students/import");
  await expectHeading(page, "Import students");
};

const previewRoster = async (page: Page): Promise<void> => {
  await openImport(page);
  const upload = page.getByRole("group", { name: "CSV file" });
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    upload.getByRole("button", { name: "Choose a file" }).click(),
  ]);
  await chooser.setFiles({
    buffer: Buffer.from(rosterCsv),
    mimeType: "text/csv",
    name: "roster-issue-41.csv",
  });
  await page.getByRole("button", { name: "Preview the rows" }).click();
  // The preview step exists before and after this ticket, so the capture can
  // use the same wait on both screens.
  await expect(
    page.getByRole("heading", { level: 2, name: "Step 2: Preview" })
  ).toBeVisible();
};

test.describe("the Admin setup exceptions", () => {
  test("the Home names the access exception and one next action", async ({
    page,
  }) => {
    await actAs(page, adminCredentials.email);
    await page.goto("/admin");
    await expectShell(page);
    await expectHeading(page, "Home");

    // One next action names the person who waits and the effect of the action.
    const card = nextActionCard(page);
    await expect(
      card.getByRole("heading", { name: "Recover the staff access" })
    ).toBeVisible();
    await expect(card).toContainText("1 staff account");
    await expect(card).toContainText("1 live placement");

    // The checks name the term and the access exception.
    const checks = page.getByRole("list", { name: "Setup checks" });
    await expect(checks).toContainText("Term");
    await expect(checks).toContainText("The term is active");
    await expect(checks).toContainText("1 staff account cannot sign in");
    await expect(checks).toContainText("Blocked");
    await expect(checks).toContainText("Roster");

    // The exception names the staff member, not only a count.
    const accessList = page.getByRole("list", {
      name: "Staff access exceptions",
    });
    await expect(accessList).toContainText(fixtures().recovery.staffName);
    await expect(accessList).toContainText("OJT Adviser");
    await expect(accessList).toContainText("1 live placement");
    await expect(accessList).toContainText("1 section course");

    // The main action reaches the record that the Admin changes.
    await expect(
      card.getByRole("link", { name: "Recover the staff access" })
    ).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText(decisionControls);
  });

  test("the staff screen names the live work and offers the recovery", async ({
    page,
  }) => {
    await actAs(page, adminCredentials.email);
    await page.goto("/admin/staff#access-exceptions");
    await expectShell(page);
    await expectHeading(page, "Staff accounts");

    const section = accessSection(page);
    await expect(
      section.getByRole("heading", { name: "Access exceptions" })
    ).toBeVisible();
    await expect(section).toContainText(fixtures().recovery.staffName);
    await expect(section).toContainText("e2e.recovery-adviser@lcc.edu.ph");
    await expect(section).toContainText("Cannot sign in");
    await expect(section).toContainText("1 live placement");
    await expect(section).toContainText("1 section course");

    // The Admin holds the access action and the assignment action.
    await expect(
      section.getByRole("button", {
        name: `Reactivate ${fixtures().recovery.staffName}`,
      })
    ).toBeVisible();
    await expect(
      section.getByRole("link", { name: "Move the live placement" })
    ).toBeVisible();
    await expect(
      section.getByRole("link", {
        name: "Change the section course adviser",
      })
    ).toBeVisible();

    // The screen states the limit of the Admin role.
    await expect(section).toContainText(
      "The Admin does not clear a folder, record hours, accept a report, or decide a company check."
    );
    await expect(page.getByRole("main")).not.toContainText(decisionControls);

    // The assignment action opens the placement that holds the live work.
    await section
      .getByRole("link", { name: "Move the live placement" })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/admin/placements/${fixtures().recovery.placementId}`, "u")
    );
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Placement"
    );
    await expect(
      page.getByRole("button", { name: "Hand over the placement" })
    ).toBeVisible();
  });

  test("the roster checks run before the commit and stay after it", async ({
    page,
  }) => {
    await actAs(page, adminCredentials.email);
    await previewRoster(page);
    const summary = page.locator("#roster-checks");
    const expectChecks = async () => {
      await expect(summary.locator("dl > div")).toHaveText([
        /Rows read\s*3/u,
        /Ready\s*1/u,
        /Failed\s*1/u,
        /Duplicate IDs\s*1/u,
      ]);
      await expect(
        summary.getByRole("list", { name: "Failed checks" })
      ).toContainText("The program is not known.");
    };

    // The counts and failed rows remain visible before and after saving.
    await expect(
      summary.getByRole("heading", { name: "Checks before the import" })
    ).toBeVisible();
    await expectChecks();
    await page.getByRole("button", { name: "Save valid rows" }).click();
    await expect(
      summary.getByRole("heading", { name: "Counts after the commit" })
    ).toBeVisible();
    await expectChecks();

    // The skipped row keeps its reason on the table after the commit.
    await expect(
      page.getByText("This student ID appears twice in the file.").first()
    ).toBeVisible();

    // The new student is on the roster, and no account was created.
    await page.goto("/admin/students");
    await page
      .getByRole("searchbox", { name: "Search students" })
      .fill("20260041");
    const imported = page.getByRole("row").filter({ hasText: "20260041" });
    await expect(imported).toBeVisible();
    await expect(imported).toContainText("No account");
  });
});

test.describe("the Admin setup on a phone", () => {
  test("the next action and the checks fit a 390 pixel screen", async ({
    page,
  }) => {
    await actAs(page, adminCredentials.email);
    await page.setViewportSize({ height: 844, width: 390 });
    await page.goto("/admin");
    await expectHeading(page, "Home");

    const card = nextActionCard(page);
    const action = card.getByRole("link", {
      name: "Recover the staff access",
    });
    await expect(action).toBeVisible();
    await expectTouchTarget(action, "the next action");

    // The screen holds one column and no sideways scroll.
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(overflow, "no sideways scroll").toBeLessThanOrEqual(1);

    const columns = await page
      .getByRole("list", { name: "Setup checks" })
      .evaluate(
        (list) => getComputedStyle(list).gridTemplateColumns.split(" ").length
      );
    expect(columns, "one column of checks").toBe(1);

    await action.click();
    await expect(page).toHaveURL(/\/admin\/staff#access-exceptions$/u);
    await expect(accessSection(page)).toContainText(
      fixtures().recovery.staffName
    );
  });
});

test.describe("the Admin setup on a keyboard", () => {
  test("the next action takes focus and opens with Enter", async ({ page }) => {
    await actAs(page, adminCredentials.email);
    await page.goto("/admin");
    await expectHeading(page, "Home");

    const reached = await tabUntil(page, "Recover the staff access");
    expect(reached, "the next action is reachable with Tab").toBe(true);

    // The focus ring is visible.
    const ring = await page.evaluate(() => {
      const element = document.activeElement;
      if (!(element instanceof HTMLElement)) {
        return "";
      }
      const style = getComputedStyle(element);
      return `${style.outlineStyle} ${style.outlineWidth} ${style.boxShadow}`;
    });
    expect(ring).not.toBe("none 0px none");

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/admin\/staff#access-exceptions$/u);
  });
});

test.describe("the Admin setup contrast", () => {
  test("the next action text and its badge meet the contrast rule", async ({
    page,
  }) => {
    await actAs(page, adminCredentials.email);
    await page.goto("/admin");

    const title = page.getByRole("heading", {
      name: "Recover the staff access",
    });
    expect(await contrastRatio(title)).toBeGreaterThanOrEqual(4.5);

    const badge = page
      .getByRole("list", { name: "Setup checks" })
      .getByText("Blocked", { exact: true });
    expect(await contrastRatio(badge)).toBeGreaterThanOrEqual(4.5);
  });
});

/**
 * The pull request screenshots. Set ADMIN_SHOTS=1 to write one image for each
 * screen. The capture names no new element, so the same block runs against the
 * screen from before this ticket and gives one before and after pair.
 */
test.describe("the setup states for the pull request", () => {
  test.skip(
    !process.env["ADMIN_SHOTS"],
    "Set ADMIN_SHOTS=1 to write the shots."
  );

  test("the Admin Home", async ({ page }) => {
    await actAs(page, adminCredentials.email);
    await page.goto("/admin");
    await expectHeading(page, "Home");
    await capture(page, "home", "desktop", { height: 1400, width: 1280 });
    await capture(page, "home", "phone", { height: 1500, width: 390 });
  });

  test("the staff access screen", async ({ page }) => {
    await actAs(page, adminCredentials.email);
    await page.goto("/admin/staff");
    await expectHeading(page, "Staff accounts");
    await capture(page, "staff", "desktop", { height: 1400, width: 1280 });
    await capture(page, "staff", "phone", { height: 1500, width: 390 });
  });

  test("the roster import checks", async ({ page }) => {
    await actAs(page, adminCredentials.email);
    await previewRoster(page);
    await capture(page, "import", "desktop", { height: 1400, width: 1280 });
    await page.goto("/admin/students/import");
    await previewRoster(page);
    await capture(page, "import", "phone", { height: 1500, width: 390 });
  });
});

test.describe("the academic setup forms", () => {
  test("the term form keeps card surfaces, native fields and client validation", async ({
    page,
  }) => {
    await actAs(page, adminCredentials.email);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/admin/terms/new");

    const group = page.getByRole("region", { name: "Term details" });
    await expect(group).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(group).toHaveCSS("background-color", "rgb(21, 31, 46)");
    await page.emulateMedia({ colorScheme: "light" });

    const code = group.getByLabel("Term code");
    const name = group.getByLabel("Term name");
    // The controls are native form fields with stable names.
    await expect(code).toHaveAttribute("name", "code");
    await expect(name).toHaveAttribute("name", "name");

    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") {
        posts.push(new URL(request.url()).pathname);
      }
    });
    await page.getByRole("button", { name: "Create term" }).click();
    await expect(page.getByText("Enter a term code.").first()).toBeVisible();
    await expect(page.getByText("Enter a term name.").first()).toBeVisible();
    // Client validation stops the post. The server stays the source of truth.
    expect(posts).toEqual([]);
  });

  test("the import keeps preview and commit apart", async ({ page }) => {
    await actAs(page, adminCredentials.email);
    await previewRoster(page);
    await expect(
      page.getByRole("heading", { level: 2, name: "Step 2: Preview" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Save valid rows" })
    ).toBeEnabled();

    // A failed row keeps its reason on the preview, before any write.
    await expect(
      page
        .getByRole("list", { name: "Failed checks" })
        .getByText("The program is not known.")
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Checks before the import" })
    ).toBeVisible();
  });
});

test.describe("academic forms without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the term form shows server field errors and keeps the typed code", async ({
    page,
  }) => {
    await actAs(page, adminCredentials.email);
    await page.goto("/admin/terms/new");
    const code = page.getByLabel("Term code");
    await code.fill("E2E-NOJS-1");
    await page.getByRole("button", { name: "Create term" }).click();
    await expect(page.getByText("Enter a term name.").first()).toBeVisible();
    await expect(code).toHaveValue("E2E-NOJS-1");
  });
});

/**
 * The recovery state. The reactivation changes the record, so the test runs
 * last and the screenshots above keep the exception state.
 */
test.describe("the Admin access recovery", () => {
  test("the Admin restores the access without a decision", async ({ page }) => {
    await actAs(page, adminCredentials.email);
    await page.goto("/admin/staff#access-exceptions");

    const section = accessSection(page);
    const reactivate = section.getByRole("button", {
      name: `Reactivate ${fixtures().recovery.staffName}`,
    });
    await reactivate.click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Undo", exact: true })
    ).toBeVisible();

    // The exception clears in place and Home names the next step.
    await expect(accessSection(page)).toContainText(
      "No access exception waits."
    );
    await page.goto("/admin");
    await expect(
      nextActionCard(page).getByRole("heading", { name: "The term is ready" })
    ).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Setup checks" })
    ).toContainText("All staff can sign in");
  });
});
