/**
 * Issue #34. The assigned OJT Adviser clears the student, or returns the folder
 * for correction. The student reads the reason beside the checklist and sends
 * the full corrected set. The three tests are serial, because each one builds
 * the state of the next one.
 *
 * Perla holds one accepted offer and no folder. No other journey touches her.
 */
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { baseURL } from "./env";
import { fixtures } from "./fixtures";
import { expectHeading } from "./journeys";
import { actAs, adviserEmail } from "./session";

test.describe.configure({ mode: "serial" });

const phone = { height: 844, width: 390 };
const narrowPhone = { height: 800, width: 320 };
const desktop = { height: 900, width: 1280 };

const returnReason = "The MOA has no attorney seal. Send the sealed copy.";
const staleNotice = "A newer copy arrived";
const effectLine = "The student can start OJT.";

/** The folder of Perla, once the adviser opens it from the queue. */
let folderPath = "";

const perlaEmail = () => fixtures().students.perla.email;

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

const pdf = (name: string) => ({
  buffer: Buffer.from(
    "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"
  ),
  mimeType: "application/pdf",
  name,
});

const uploadFullSet = async (page: Page, suffix = "") => {
  await page
    .locator('input[name="companyAcceptance"]')
    .setInputFiles(pdf(`acceptance${suffix}.pdf`));
  await page
    .locator('input[name="memorandum"]')
    .setInputFiles(pdf(`moa${suffix}.pdf`));
  await page
    .locator('input[name="statementOfCoResponsibility"]')
    .setInputFiles(pdf(`scr${suffix}.pdf`));
};

const openPerlaFolder = async (page: Page) => {
  await page.goto("/adviser/placements");
  await expectHeading(page, "Students and folders");
  const row = page.getByRole("listitem").filter({ hasText: "Perla Ocampo" });
  await row.getByRole("link", { name: "Open the folder" }).click();
  await expectHeading(page, "Initial folder check");
  folderPath = new URL(page.url()).pathname;
};

const fillClear = async (page: Page) => {
  const form = page.locator(
    'form[action="?/decide"]:has(input[value="cleared"])'
  );
  await form.getByLabel("Start date").fill("2026-12-01");
  await form.getByLabel("End date").fill("2027-03-01");
  await form.getByLabel("Company supervisor").fill("Rafael Dizon");
};

test("the student sends the initial folder for the accepted offer", async ({
  page,
}) => {
  await actAs(page, perlaEmail());
  await page.setViewportSize(phone);
  await page.goto("/student/placement");
  await expectHeading(page, "Initial folder");

  // Perla holds one accepted offer, so the Catalyst route is the open choice.
  await expect(
    page.getByRole("radio", { name: /Catalyst offer/u })
  ).toBeChecked();
  await expect(page.getByText(fixtures().company.name).first()).toBeVisible();

  await uploadFullSet(page);
  await page.getByRole("button", { name: "Send the full folder" }).click();

  await expect(page.getByText("Send receipt", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Revision 1", { exact: true }).first()
  ).toBeVisible();
  // A receipt is not permission to start.
  await expect(
    page.getByText("Do not start OJT yet", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open weekly reports" })
  ).toHaveCount(0);
});

test("the adviser refuses a stale copy, confirms the record, and clears once", async ({
  page,
  browser,
}) => {
  await actAs(page, adviserEmail);
  await page.setViewportSize(desktop);
  await openPerlaFolder(page);
  expect(folderPath).not.toBe("");

  // The screen names the student, the company, and the three signed files.
  await expect(page.getByText("Perla Ocampo").first()).toBeVisible();
  await expect(
    page.getByText(fixtures().company.name, { exact: true }).first()
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Download the file" })
  ).toHaveCount(3);

  // The clear names the record and the effect before the adviser commits.
  await fillClear(page);
  await page.getByRole("button", { name: "Review the clearance" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Perla Ocampo");
  await expect(dialog).toContainText(fixtures().company.name);
  await expect(dialog).toContainText("Dec 1, 2026");
  await expect(dialog).toContainText("Mar 1, 2027");
  await expect(dialog).toContainText(effectLine);
  expect(
    await contrastRatio(dialog.locator("[data-slot=alert-dialog-description]"))
  ).toBeGreaterThanOrEqual(4.5);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  // Cancel puts the focus back on the control that opened the dialog.
  await expect(
    page.getByRole("button", { name: "Review the clearance" })
  ).toBeFocused();

  // A second adviser tab returns the folder. The first tab keeps revision 1.
  const secondTab = await page.context().newPage();
  await secondTab.setViewportSize(desktop);
  await secondTab.goto(folderPath);
  await expectHeading(secondTab, "Initial folder check");
  const returnForm = secondTab.locator(
    'form[action="?/decide"]:has(input[value="returned"])'
  );
  await returnForm.getByLabel("Return the full set").fill("No seal");
  await returnForm.getByRole("button", { name: "Return the folder" }).click();
  await expect(
    secondTab.getByText("Name the item to correct in 10 characters or more.")
  ).toBeVisible();
  await returnForm.getByLabel("Return the full set").fill(returnReason);
  await returnForm.getByRole("button", { name: "Return the folder" }).click();
  await expect(
    secondTab.getByText(
      "The folder is back with the student. OJT cannot start before clearance.",
      { exact: true }
    )
  ).toBeVisible();
  await expect(
    secondTab.getByRole("button", { name: "Review the clearance" })
  ).toHaveCount(0);
  await secondTab.close();

  // The student reads the reason beside the checklist and the earlier version.
  const studentContext = await browser.newContext({ baseURL });
  const studentPage = await studentContext.newPage();
  await actAs(studentPage, perlaEmail());
  await studentPage.setViewportSize(phone);
  await studentPage.goto("/student/placement");
  await expectHeading(studentPage, "Initial folder");

  const checklist = studentPage.getByRole("region", {
    name: "The three items",
  });
  await expect(checklist.getByText(returnReason)).toBeVisible();
  await expect(
    studentPage.getByText("Folder history", { exact: true })
  ).toBeVisible();
  const returnedBadge = studentPage
    .getByText("Returned for correction", { exact: true })
    .first();
  await expect(returnedBadge).toBeVisible();
  expect(await contrastRatio(returnedBadge)).toBeGreaterThanOrEqual(4.5);
  await expect(
    studentPage.getByText("Revision 1", { exact: true }).first()
  ).toBeVisible();

  // The one column fits a 320 CSS pixel screen.
  await studentPage.setViewportSize(narrowPhone);
  expect(
    await studentPage.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    )
  ).toBe(false);

  // The full corrected set goes back as revision 2, and revision 1 stays.
  await uploadFullSet(studentPage, "-corrected");
  await studentPage
    .getByRole("button", { name: "Send the full folder" })
    .click();
  await expect(
    studentPage.getByText("Send receipt", { exact: true })
  ).toBeVisible();
  await expect(
    studentPage.getByText("Revision 2", { exact: true }).first()
  ).toBeVisible();
  await expect(
    studentPage.getByText("moa-corrected.pdf", { exact: true }).first()
  ).toBeVisible();
  await expect(
    studentPage.getByText("Revision 1", { exact: true }).first()
  ).toBeVisible();
  const returnedBadgeAgain = studentPage
    .getByText("Returned for correction", { exact: true })
    .first();
  await expect(returnedBadgeAgain).toBeVisible();
  await expect(
    studentPage.getByText("Do not start OJT yet", { exact: true })
  ).toBeVisible();

  // The first tab still holds revision 1. The decision is refused.
  await page.getByRole("button", { name: "Review the clearance" }).click();
  const staleDialog = page.getByRole("alertdialog");
  await expect(staleDialog).toBeVisible();
  await expect(staleDialog).toContainText("Perla Ocampo");
  await staleDialog
    .getByRole("button", { name: "Clear the student to start" })
    .click();
  await expect(page.getByText(staleNotice)).toBeVisible();
  await expect(page.getByText(/Revision 2/u).first()).toBeVisible();

  // The adviser reloads, reads revision 2, and clears the student once.
  await page.reload();
  await expectHeading(page, "Initial folder check");
  await expect(page.getByText(/moa-corrected\.pdf/u).first()).toBeVisible();
  await fillClear(page);
  await page.getByRole("button", { name: "Review the clearance" }).click();
  const clearDialog = page.getByRole("alertdialog");
  await expect(clearDialog).toContainText(effectLine);
  await clearDialog
    .getByRole("button", { name: "Clear the student to start" })
    .click();
  await expect(
    page.getByText("The student is cleared to start.")
  ).toBeVisible();
  await expect(
    page.getByText(
      "The folder is cleared. The student can record the OJT weeks."
    )
  ).toBeVisible();

  // Only the clearance lets the student start.
  await studentPage.setViewportSize(phone);
  await studentPage.goto("/student/placement");
  await expect(
    studentPage.getByText(
      "The adviser cleared the folder. You can start OJT and keep the original signed papers."
    )
  ).toBeVisible();
  await expect(
    studentPage.getByRole("link", { name: "Open weekly reports" })
  ).toBeVisible();
  await studentContext.close();
});

/** Post the decision form the way a browser posts it, and read the answer. */
const postDecision = async (
  page: Page,
  form: Record<string, string>
): Promise<string> => {
  const answer = await page.request.post(`${baseURL}${folderPath}?/decide`, {
    form,
    headers: {
      accept: "application/json",
      origin: baseURL,
      "x-sveltekit-action": "true",
    },
  });
  return answer.text();
};

const reloadMessage =
  "Reload the folder. The decision needs the copy that waits for a check.";

test("the decision needs the copy that the screen read", async ({ page }) => {
  await actAs(page, adviserEmail);
  expect(folderPath).not.toBe("");

  // A submit without the revision names no copy, so the server refuses it.
  const omitted = await postDecision(page, {
    decision: "returned",
    reason: "The MOA has no seal at all.",
  });
  expect(omitted).toContain('"type":"failure"');
  expect(omitted).toContain(reloadMessage);

  // A revision that is not a count is refused the same way.
  const invalid = await Promise.all(
    ["", "one", "0"].map((expectedRevision) =>
      postDecision(page, {
        decision: "cleared",
        endsAt: "2027-03-01",
        expectedRevision,
        startsAt: "2026-12-01",
        supervisorName: "Rafael Dizon",
      })
    )
  );
  expect(invalid).toHaveLength(3);
  for (const body of invalid) {
    expect(body).toContain('"type":"failure"');
    expect(body).toContain(reloadMessage);
  }

  // The refused submits changed no copy. The one decision still stands.
  await page.goto(folderPath);
  await expectHeading(page, "Initial folder check");
  await expect(
    page.getByText(
      "The folder is cleared. The student can record the OJT weeks."
    )
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Review the clearance" })
  ).toHaveCount(0);
});

test("the cleared folder keeps one decision and refuses a repeat", async ({
  page,
}) => {
  await actAs(page, adviserEmail);
  expect(folderPath).not.toBe("");

  const repeat = await postDecision(page, {
    decision: "returned",
    expectedRevision: "2",
    reason: "The MOA has no seal at all.",
  });
  expect(repeat).toContain('"type":"failure"');
  expect(repeat).toContain("already holds a decision");
});
