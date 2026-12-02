/**
 * Issue 36: a student prepares or sends a Weekly Accomplishment Report and
 * sees the hours that count. The private journal feeds a draft. A signed file
 * can go without a draft. The adviser records the signed total once, or returns
 * the week with a reason. The earlier versions stay on record.
 *
 * The journey also holds the phone, keyboard, contrast, and recovery checks.
 */
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { baseURL } from "./env";
import { actAs, adviserEmail, studentEmail } from "./session";

const noteBody = "Cleaned 2 office computers and checked the network cable.";

/** The smallest file that the upload check reads as a PDF. */
const signedPdf = (label: string) => ({
  buffer: Buffer.from(
    `%PDF-1.4\n% ${label}\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`
  ),
  mimeType: "application/pdf",
  name: `${label}.pdf`,
});

/** The one file input that a form holds. The screen names the drop area. */
const fileInput = (page: Page): Locator =>
  page.locator('input[type="file"][name="file"]');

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

/** The day count from one ISO day. */
const dayAfter = (iso: string, days: number): string =>
  new Date(new Date(`${iso}T00:00:00.000Z`).getTime() + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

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

/**
 * Send one form action from a stale tab. The browser would send the origin, so
 * the request does the same. A refused decision answers with the failure code.
 */
const postAction = (page: Page, path: string, form: Record<string, string>) =>
  page.request.post(`${baseURL}${path}`, {
    form,
    headers: { origin: baseURL },
  });

test.describe("the weekly report journey", () => {
  test("the journal stays private and its note reaches a WAR draft", async ({
    page,
  }) => {
    await actAs(page, studentEmail);

    // The student writes one private note.
    await page.goto("/student/journal");
    await expect(
      page.getByRole("heading", { level: 1, name: "Private journal" })
    ).toBeVisible();
    await page.getByLabel("What did you do?").fill(noteBody);
    await page.getByRole("button", { name: "Save the note" }).click();
    await expect(
      page.getByRole("button", { name: "Save the change" }).first()
    ).toBeVisible();

    // Hold the client scripts so the server-rendered form is visible first.
    const clientScripts = Promise.withResolvers<undefined>();
    await page.route("**/_app/immutable/**/*.js", async (route) => {
      await clientScripts.promise;
      await route.continue();
    });
    const noteSelect = page.getByLabel("Journal note");
    try {
      await page.goto("/student/war/new", { waitUntil: "domcontentloaded" });
      await expect(
        page.getByRole("heading", { level: 1, name: "Create a weekly report" })
      ).toBeVisible();
      expect(await noteSelect.isDisabled()).toBe(true);
    } finally {
      clientScripts.resolve(undefined);
    }

    // The draft copies the note once the form can handle the selection.
    await expect(noteSelect).toBeEnabled();
    await noteSelect.selectOption({ index: 1 });
    await page.getByRole("button", { name: "Copy into the day" }).click();
    await expect(page.getByText(/Copied the note from/u)).toBeVisible();

    const values = await page
      .getByRole("textbox", { name: "Accomplishments" })
      .evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLTextAreaElement).value)
      );
    expect(values.filter((value) => value === noteBody)).toHaveLength(1);

    // The adviser reaches neither the journal page nor its text.
    await actAs(page, adviserEmail);
    const refused = await page.goto("/student/journal");
    expect(refused?.status()).toBe(403);
    await expect(page.getByText(noteBody)).toHaveCount(0);
    await page.goto("/adviser");
    await expect(page.getByRole("link", { name: /journal/iu })).toHaveCount(0);

    // The student takes the note back out.
    await actAs(page, studentEmail);
    await page.goto("/student/journal");
    await page.getByRole("button", { name: "Delete the note" }).click();
    await expect(page.getByText("No note yet")).toBeVisible();
  });

  test("the week list tells the draft, the sent week, and the counted hours apart", async ({
    page,
  }) => {
    await actAs(page, studentEmail);
    await page.goto("/student/war");
    await expect(
      page.getByRole("heading", { level: 1, name: "Weekly reports" })
    ).toBeVisible();

    // The seed holds one draft week, one signed week, and one recorded week.
    await expect(page.getByText("Draft", { exact: true })).toBeVisible();
    await expect(page.getByText("In review", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Hours recorded", { exact: true }).first()
    ).toBeVisible();

    // The counted hours stay apart from the drafts. One recorded week holds 10 h.
    await expect(
      page.getByText("Recorded", { exact: true }).first()
    ).toBeVisible();
    await expect(page.getByText("of 10 h")).toBeVisible();
    await expect(page.getByText("10 h", { exact: true }).first()).toBeVisible();
  });

  test("the adviser returns a week with a reason and the student sees the new signature need", async ({
    page,
  }) => {
    const reason =
      "The weekly total does not match the daily hours. Correct the total and get a new signature.";

    // The adviser finds the signed week in the queue and reads the file.
    await actAs(page, adviserEmail);
    await page.goto("/adviser/war?search=Maria");
    const openReport = page.getByRole("link", { name: "Open the report" });
    await expect(openReport).toHaveCount(1);
    await openReport.click();
    await expect(page).toHaveURL(/\/adviser\/war\/[^/?]+$/u);
    const reviewPath = new URL(page.url()).pathname;
    await expect(
      page.getByRole("heading", { level: 1, name: "Review the signed report" })
    ).toBeVisible();
    await expect(page.getByText("signed-week.pdf")).toBeVisible();

    await page.getByLabel("Return for correction").fill(reason);
    await page.getByRole("button", { name: "Return the report" }).click();
    await expect(
      page.getByText(
        "The report is back with the student. Its hours do not count."
      )
    ).toBeVisible();
    await expect(
      page.getByText(
        "The report is back with the student. No decision is open on this revision."
      )
    ).toBeVisible();

    // A stale tab cannot decide the same revision twice.
    const secondReturn = await postAction(
      page,
      `${reviewPath}?/returnForCorrection`,
      { reason: "A second decision on the same revision." }
    );
    expect(secondReturn.status()).toBe(404);
    expect(await secondReturn.text()).toContain(
      "This week holds no signed report that waits for a decision."
    );

    // The student reads the reason and the need for a new signature.
    await actAs(page, studentEmail);
    await page.goto("/student/war");
    await expect(
      page.getByText("Returned for correction").first()
    ).toBeVisible();
    await expect(page.getByText(reason)).toBeVisible();

    await page.goto(reviewPath.replace("/adviser/war/", "/student/war/"));
    await expect(
      page.getByText("The adviser returned this week")
    ).toBeVisible();
    await expect(page.getByText(reason).first()).toBeVisible();
    await expect(
      page.getByText("Send the corrected week", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(/A corrected total needs a new supervisor signature/u)
    ).toBeVisible();
  });

  test("a signed WAR goes without a draft, a corrected copy needs a new signature, and the total counts once", async ({
    page,
  }) => {
    // The journey signs in four times, so it holds a larger budget.
    test.slow();

    const reason =
      "The week number is wrong on the signed copy. Get the correct week signed again.";

    // The student sends a signed week that has no Catalyst draft.
    await actAs(page, studentEmail);
    await page.goto("/student/war/upload");
    await expect(
      page.getByRole("heading", { level: 1, name: "Upload a signed WAR" })
    ).toBeVisible();
    await expect(
      page.getByText(/You do not enter the daily rows again/u)
    ).toBeVisible();

    // The seed holds the last three weeks, so the new week takes the next one.
    const defaultStart = await page.getByLabel("Week start").inputValue();
    const weekStart = dayAfter(defaultStart, 7);
    const weekEnd = dayAfter(weekStart, 6);
    const signedFile = signedPdf("outside-signed-week");

    await page.getByLabel("Week start").fill(weekStart);
    await page.getByLabel("Week end").fill(weekEnd);
    await fileInput(page).setInputFiles(signedFile);
    await page.getByRole("button", { name: "Submit signed WAR" }).click();
    await expect(page).not.toHaveURL(/\/student\/war\/upload$/u);
    const weekPath = new URL(page.url()).pathname;
    const adviserPath = weekPath.replace("/student/war/", "/adviser/war/");

    // The week page is the receipt. The file waits for the adviser.
    await expect(
      page.getByText("In review", { exact: true }).first()
    ).toBeVisible();
    await expect(page.getByText("Revision 1").first()).toBeVisible();

    // The same send again opens the week that Catalyst holds. It counts once.
    await page.goto("/student/war/upload");
    await page.getByLabel("Week start").fill(weekStart);
    await page.getByLabel("Week end").fill(weekEnd);
    await fileInput(page).setInputFiles(signedFile);
    await page.getByRole("button", { name: "Submit signed WAR" }).click();
    await expect(page).toHaveURL(
      new RegExp(`${weekPath.replaceAll("/", "\\/")}$`, "u")
    );
    await expect(
      page.getByText("In review", { exact: true }).first()
    ).toBeVisible();

    // The adviser returns that week with a reason.
    await actAs(page, adviserEmail);
    await page.goto(adviserPath);
    await page.getByLabel("Return for correction").fill(reason);
    await page.getByRole("button", { name: "Return the report" }).click();
    await expect(
      page.getByText(
        "The report is back with the student. Its hours do not count."
      )
    ).toBeVisible();

    // The student sends the corrected and signed copy of the same week.
    await actAs(page, studentEmail);
    await page.goto(weekPath);
    await expect(
      page.getByText("The adviser returned this week")
    ).toBeVisible();
    await expect(page.getByText(reason).first()).toBeVisible();
    await expect(
      page.getByText(/A corrected total needs a new supervisor signature/u)
    ).toBeVisible();

    await fileInput(page).setInputFiles(signedPdf("corrected-signed-week"));
    await page
      .getByRole("button", { name: "Submit the corrected week" })
      .click();
    await expect(
      page
        .getByText(
          "The signed report is in review. The adviser checks it next."
        )
        .first()
    ).toBeVisible();
    await expect(page.getByText("Revision 2").first()).toBeVisible();
    await expect(
      page.getByText(/Reason: The week number is wrong/u)
    ).toBeVisible();

    // The adviser decision controls keep the 44 pixel target on a phone.
    await actAs(page, adviserEmail);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(adviserPath);
    await expectTouchTarget(
      page.getByRole("button", { name: "Record hours" }),
      "Record hours"
    );
    await expectTouchTarget(
      page.getByRole("button", { name: "Return the report" }),
      "Return the report"
    );

    // The adviser records the total that the signed copy shows.
    await page.getByLabel("Hours", { exact: true }).fill("7");
    await page.getByLabel("Minutes", { exact: true }).fill("30");
    await page.getByRole("button", { name: "Record hours" }).click();
    await expect(
      page.getByText(
        "Hours recorded: 7 h 30 min. The student sees the new total."
      )
    ).toBeVisible();
    await expect(
      page.getByText(
        "The hours are already recorded for this week. A second decision is not allowed."
      )
    ).toBeVisible();

    // A stale tab cannot record the same revision twice.
    const secondRecord = await postAction(page, `${adviserPath}?/recordHours`, {
      hours: "7",
      minutes: "30",
    });
    expect(secondRecord.status()).toBe(404);

    // The student sees the counted hours and both signed versions.
    await actAs(page, studentEmail);
    await page.goto("/student/war");
    await expect(page.getByText("17 h 30 min")).toBeVisible();
    await expect(
      page.getByText("7 h 30 min", { exact: true }).first()
    ).toBeVisible();

    await page.goto(weekPath);
    await expect(page.getByText("Revision 1").first()).toBeVisible();
    await expect(page.getByText("Revision 2").first()).toBeVisible();
    await expect(
      page.getByText(/Reason: The week number is wrong/u)
    ).toBeVisible();
    await expect(
      page.getByText("7 h 30 min", { exact: true }).first()
    ).toBeVisible();
  });

  test("the signed upload screen fits a phone, moves by keyboard, and keeps its values", async ({
    page,
  }) => {
    await actAs(page, studentEmail);
    await page.setViewportSize({ width: 320, height: 720 });

    // The weekly report controls keep the 44 pixel target on a phone.
    await page.goto("/student/war");
    await expect(
      page.getByRole("heading", { level: 1, name: "Weekly reports" })
    ).toBeVisible();
    await expectTouchTarget(
      page.getByRole("link", { name: "Create WAR" }).first(),
      "Create WAR"
    );
    await expectTouchTarget(
      page.getByRole("link", { name: "Upload signed WAR" }),
      "Upload signed WAR"
    );
    await expectTouchTarget(
      page.getByRole("link", { name: /^Open the (?:week|draft)$/u }).first(),
      "Open the week"
    );
    await expectTouchTarget(
      page.getByRole("link", { name: "Download the signed file" }).first(),
      "Download the signed file"
    );

    await page.goto("/student/war/upload");
    await page.evaluate(() => document.fonts.ready);

    // The screen never scrolls sideways at 320 CSS pixels.
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // The one main action keeps the 44 by 44 CSS pixel target.
    const submit = page.getByRole("button", { name: "Submit signed WAR" });
    await expectTouchTarget(submit, "Submit signed WAR");

    // The file control takes keyboard focus and shows the focus ring.
    const chooseFile = page.getByRole("button", { name: "Choose a file" });
    const weekNumber = page.getByLabel("Week number");
    await weekNumber.focus();
    await expect(weekNumber).toBeFocused();

    await expect
      .poll(
        async () => {
          await page.keyboard.press("Tab");
          return chooseFile.evaluate(
            (element) => element === document.activeElement
          );
        },
        { message: "the file control takes keyboard focus" }
      )
      .toBe(true);

    const focus = await chooseFile.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        boxShadow: style.boxShadow,
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
      };
    });
    expect(
      focus.boxShadow !== "none" ||
        (focus.outlineStyle !== "none" && focus.outlineWidth !== "0px")
    ).toBe(true);

    // A send without a file states the problem and keeps the week values.
    await weekNumber.fill("4");
    await submit.click();
    await expect(
      page.getByText("The file is empty. Choose the signed report.")
    ).toBeVisible();
    await expect(weekNumber).toHaveValue("4");

    // The text stays inside the screen when the student enlarges it.
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    await page.evaluate(() => document.fonts.ready);
    const enlarged = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(enlarged).toBeLessThanOrEqual(1);
  });

  test("the signed upload text keeps WCAG AA contrast in both themes", async ({
    page,
  }) => {
    await actAs(page, studentEmail);
    await page.goto("/student/war/upload");

    const texts: { locator: Locator; name: string }[] = [
      {
        locator: page.getByRole("heading", {
          level: 1,
          name: "Upload a signed WAR",
        }),
        name: "the page heading",
      },
      { locator: page.getByLabel("Week number"), name: "the week field" },
      {
        locator: page.getByText(/up to 10 MB/u).first(),
        name: "the file rule",
      },
      {
        locator: page.getByRole("button", { name: "Submit signed WAR" }),
        name: "the main action",
      },
    ];

    /** Read every text of the screen in one theme. */
    const checkTheme = async (theme: string): Promise<void> => {
      if (theme === "dark") {
        await page.evaluate(() =>
          document.documentElement.classList.add("dark")
        );
      }
      // The controls animate their colours. The check reads the end state.
      await page.addStyleTag({
        content:
          "*, *::before, *::after { transition-duration: 0s !important; }",
      });
      const ratios = await Promise.all(
        texts.map(async (text) => ({
          name: text.name,
          ratio: await contrastRatio(text.locator),
        }))
      );
      for (const row of ratios) {
        expect(
          row.ratio,
          `${row.name} keeps WCAG AA contrast in the ${theme} theme`
        ).toBeGreaterThanOrEqual(4.5);
      }
    };

    await checkTheme("light");
    await checkTheme("dark");
  });

  test("an invalid upload explains the fix and keeps the other weeks", async ({
    page,
  }) => {
    await actAs(page, studentEmail);
    await page.goto("/student/war/upload");
    const weeksBefore = await page.getByText("Week ", { exact: false }).count();

    await fileInput(page).setInputFiles({
      buffer: Buffer.from("This is not a PDF."),
      mimeType: "text/plain",
      name: "signed-notes.txt",
    });
    await page.getByLabel("Week number").fill("5");
    await page.getByRole("button", { name: "Submit signed WAR" }).click();

    await expect(page.getByText("Choose a PDF file.").first()).toBeVisible();
    await expect(page.getByLabel("Week number")).toHaveValue("5");
    expect(await page.getByText("Week ", { exact: false }).count()).toBe(
      weeksBefore
    );
  });

  test("a repeated private save stays quiet and does not refetch", async ({
    page,
  }) => {
    await actAs(page, studentEmail);
    await page.goto("/student/journal");
    const note = "Checked the printer paper and the label maker.";
    await page.getByLabel("What did you do?").fill(note);
    await page.getByRole("button", { name: "Save the note" }).click();
    await expect(
      page.getByRole("button", { name: "Save the change" }).first()
    ).toBeVisible();
    await page.waitForLoadState("networkidle");

    let reads = 0;
    page.on("request", (request) => {
      if (
        request.method() === "GET" &&
        request.url().includes("/student/journal/data")
      ) {
        reads += 1;
      }
    });
    await page.getByRole("button", { name: "Save the change" }).click();
    await expect(
      page.getByText("That note is already saved. No changes made.")
    ).toBeVisible();
    expect(reads).toBe(0);
    await expect(
      page.getByRole("textbox", { name: /^Note for /u }).first()
    ).toHaveValue(note);
  });

  test("a saved draft that did not change reports no new save", async ({
    page,
  }) => {
    await actAs(page, studentEmail);
    await page.goto("/student/war");
    const draft = page.getByRole("link", { name: "Open the draft" }).first();
    await expect(draft).toBeVisible();
    await draft.click();
    await page.getByRole("button", { name: "Save the draft" }).click();
    await expect(
      page.getByText("That draft is already saved. No changes made.")
    ).toBeVisible();
  });
});
