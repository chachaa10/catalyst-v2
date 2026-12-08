import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { fixtures } from "./e2e.fixture";
import { adminCredentials } from "./env";
import { expectHeading, expectShell } from "./journeys";
import { actAs } from "./session";

const csvHeader =
  "studentId,firstName,middleName,surname,extensionName,yearLevel,program,sectionCourse,email";

const rosterCsv = [
  csvHeader,
  "20260041,Juan,Bautista,Cruz,,4,bscs,BSCS4A OJT,e2e.import41@lcc.edu.ph",
  "20260041,Juana,Bautista,Cruz,,4,bscs,BSCS4A OJT,e2e.import41b@lcc.edu.ph",
  "20260042,Luis,,Reyes,,4,zzzz,BSCS4A OJT,e2e.import42@lcc.edu.ph",
].join("\n");

type Rgba = [number, number, number, number];

const parseColor: (value: string) => Rgba = (value) => {
  const parts = value.match(/[\d.]+/gu)?.map(Number) ?? [];

  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
};

const channel: (value: number) => number = (value) => {
  const scaled = value / 255;

  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
};

const luminance: (color: Rgba) => number = ([red, green, blue]) =>
  0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);

const groundColor: (backgrounds: string[]) => Rgba = (backgrounds) => {
  for (const value of backgrounds) {
    const colour = parseColor(value);

    if (colour[3] > 0) {
      return colour;
    }
  }

  return [255, 255, 255, 1];
};

const expectTouchTarget = async (locator: Locator, name: string) => {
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

const contrastRatio = async (locator: Locator) => {
  const styles = await locator.evaluate((element) => {
    const backgrounds: string[] = [];
    let current: Element | null = element;

    while (current) {
      backgrounds.push(getComputedStyle(current).backgroundColor);
      current = current.parentElement;
    }

    return { backgrounds, text: getComputedStyle(element).color };
  });

  const text = parseColor(styles.text);
  const background = groundColor(styles.backgrounds);
  const lighter = Math.max(luminance(text), luminance(background));
  const darker = Math.min(luminance(text), luminance(background));

  return (lighter + 0.05) / (darker + 0.05);
};

const nextActionCard = (page: Page) => page.locator("#next-action");

const accessSection = (page: Page) => page.locator("#access-exceptions");

const decisionControls =
  /clear the folder|accept the narrative|record the hours|decide the review|approve the company/iu;

const tabUntil: (
  page: Page,
  label: string,
  left?: number
) => Promise<boolean> = async (page, label, left = 40) => {
  if (left === 0) {
    return false;
  }

  await page.keyboard.press("Tab");

  const name = await page.evaluate<string>(() => {
    const element = document.activeElement;

    return element?.textContent?.trim() ?? "";
  });

  return name === label ? true : await tabUntil(page, label, left - 1);
};

const capture = async (
  page: Page,
  screen: string,
  device: string,
  size: { height: number; width: number }
) => {
  const phase = process.env["EVIDENCE_PHASE"] ?? "after";
  await page.setViewportSize(size);
  await page.screenshot({
    fullPage: true,
    path: `tmp/issue-41-evidence/${phase}-${screen}-${device}.png`,
  });
};

const openImport = async (page: Page) => {
  await page.goto("/admin/students/import");
  await expectHeading(page, "Import students");
};

const previewRoster = async (page: Page) => {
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

    const card = nextActionCard(page);
    await expect(
      card.getByRole("heading", { name: "Recover the staff access" })
    ).toBeVisible();
    await expect(card).toContainText("1 staff account");
    await expect(card).toContainText("1 live placement");

    const checks = page.getByRole("list", { name: "Setup checks" });
    await expect(checks).toContainText("Term");
    await expect(checks).toContainText("The term is active");
    await expect(checks).toContainText("1 staff account cannot sign in");
    await expect(checks).toContainText("Blocked");
    await expect(checks).toContainText("Roster");

    const accessList = page.getByRole("list", {
      name: "Staff access exceptions",
    });

    await expect(accessList).toContainText(fixtures().recovery.staffName);
    await expect(accessList).toContainText("OJT Adviser");
    await expect(accessList).toContainText("1 live placement");
    await expect(accessList).toContainText("1 section course");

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

    await expect(section).toContainText(
      "The Admin does not clear a folder, record hours, accept a report, or decide a company check."
    );
    await expect(page.getByRole("main")).not.toContainText(decisionControls);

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

    await expect(
      summary.getByRole("heading", { name: "Checks before the import" })
    ).toBeVisible();
    await expectChecks();
    await page.getByRole("button", { name: "Save valid rows" }).click();
    await expect(
      summary.getByRole("heading", { name: "Counts after the commit" })
    ).toBeVisible();
    await expectChecks();

    await expect(
      page.getByText("This student ID appears twice in the file.").first()
    ).toBeVisible();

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
    expect(reached, "the next action is reachable with Tab").toBeTruthy();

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

test.describe("the setup states for the pull request", () => {
  test.skip(
    process.env["ADMIN_SHOTS"] === undefined ||
      process.env["ADMIN_SHOTS"].length === 0,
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
