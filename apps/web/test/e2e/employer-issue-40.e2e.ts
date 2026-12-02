/**
 * Ticket #40. The Employer opening and the application actions.
 *
 * The employer prepares an opening, sees the exact block when a publish fails,
 * and keeps the draft. The application screen names the next action, and a
 * costly action confirms with the record and the effect. The hosted students
 * stay in the company scope.
 *
 * The phone, keyboard, contrast, and recovery checks sit beside the journeys.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import {
  closeEmployerDatabase,
  createEmployerOpening,
  expirePostingDeadline,
  openCompanyRegistrationReview,
  restoreCompanyRegistrationReview,
  restorePostingDeadline,
} from "./employer-rows";
import type { EmployerOpeningRows } from "./employer-rows";
import { repositoryRoot } from "./env";
import { expectHeading } from "./journeys";
import { actAs, employerEmail } from "./session";

/** The employer of the second company. It holds no placement. */
const otherCompanyEmail = "e2e.employer2@horizonlabs.test";

const dateIn = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/** The one offer answer deadline that the confirm and the screen name. */
const offerDeadline = "2026-12-20";
const offerDeadlineText = "Dec 20, 2026";

let rows: EmployerOpeningRows;

test.beforeAll(async () => {
  rows = await createEmployerOpening();
});

test.afterAll(async () => {
  await closeEmployerDatabase();
});

/**
 * Open a screen and wait for the client script.
 * A click that runs before the script lands changes nothing.
 */
const openPage = async (page: Page, route: string): Promise<void> => {
  await page.goto(route);
  await page.waitForLoadState("networkidle");
};

/** Click a control that opens a dialog. A stale click is tried again. */
const clickUntilDialog = async (
  page: Page,
  control: Locator,
  dialog: Locator
): Promise<void> => {
  await expect(async () => {
    await control.click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
};

/** The one region that names the next action on the screen. */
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

/** A 320 pixel screen asks for no sideways scroll. */
const scrollWidthOf = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

test.describe("the employer opening", () => {
  test("a failed field keeps every draft value", async ({ page }) => {
    await actAs(page, rows.email);
    await page.goto("/employer/postings");
    await expectHeading(page, "Postings");

    await page.getByLabel("Program").selectOption({ index: 1 });
    await page.getByLabel("Title").fill("Synthetic Lab Intern");
    await page.getByLabel("Description").fill("Too short.");
    await page.getByLabel("Place").fill("Quezon City");
    await page.getByLabel("Slots").fill("2");
    await page.getByLabel("Starts").fill("2026-12-01");
    await page.getByLabel("Ends").fill("2027-03-01");
    await page.getByLabel("Application deadline").fill("2026-11-30");
    await page.getByRole("button", { name: "Create the draft" }).click();

    // The field error names the field, and the draft stays in the form.
    await expect(page.getByText("Use 20 characters or more.")).toBeVisible();
    await expect(page.getByText("The opening is not saved")).toBeVisible();
    await expect(page.getByLabel("Title")).toHaveValue("Synthetic Lab Intern");
    await expect(page.getByLabel("Description")).toHaveValue("Too short.");
    await expect(page.getByLabel("Place")).toHaveValue("Quezon City");
    await expect(page.getByLabel("Application deadline")).toHaveValue(
      "2026-11-30"
    );
  });

  test("a stale publish names the exact block and keeps the draft", async ({
    page,
  }) => {
    await actAs(page, rows.email);
    await openPage(page, `/employer/postings/${rows.draftPostingId}`);
    await expectHeading(page, "Synthetic Support Intern");

    // The screen names the next action before the employer acts.
    await expect(
      nextAction(page).getByText("Publish the posting to your program")
    ).toBeVisible();

    // The deadline passes while the page stays open, so the publish must fail.
    await expirePostingDeadline(rows.draftPostingId);
    try {
      await nextAction(page)
        .getByRole("button", { name: "Publish the posting" })
        .click();

      await expect(
        page.getByText("The draft stays unpublished", { exact: true })
      ).toBeVisible();
      await expect(
        page.getByText("The deadline has passed.", { exact: true })
      ).toBeVisible();

      // The record is still a draft. The next read names the block and the fix.
      await page.reload();
      await expect(
        nextAction(page).getByText("Publishing is blocked", { exact: true })
      ).toBeVisible();
      await expect(
        nextAction(page).getByText("The deadline has passed.", { exact: true })
      ).toBeVisible();
      await expect(
        nextAction(page).getByText(
          "Set a later application deadline, then publish."
        )
      ).toBeVisible();
      await expect(
        nextAction(page).getByRole("button", { name: "Publish the posting" })
      ).toBeDisabled();
    } finally {
      await restorePostingDeadline(rows.draftPostingId);
    }

    // The restored deadline opens the publish again.
    await page.reload();
    await expect(
      nextAction(page).getByText("Publish the posting to your program")
    ).toBeVisible();
  });

  test("the company check names the exact publishing block", async ({
    page,
  }) => {
    // The auditor journey decides the seeded registration, so this test writes
    // the open check that the block names. The decided state returns after it.
    const decided = await openCompanyRegistrationReview();
    try {
      await actAs(page, employerEmail);
      await page.goto("/employer/postings");
      await expectHeading(page, "Postings");

      await page.getByLabel("Program").selectOption({ index: 1 });
      await page.getByLabel("Title").fill("Synthetic Blocked Intern");
      await page
        .getByLabel("Description")
        .fill("A draft that the company check still blocks for now.");
      await page.getByLabel("Place").fill("Quezon City");
      await page.getByLabel("Slots").fill("1");
      // Keep the deadline in the future so it cannot mask the company check.
      await page.getByLabel("Starts").fill(dateIn(14));
      await page.getByLabel("Ends").fill(dateIn(90));
      await page.getByLabel("Application deadline").fill(dateIn(7));
      await page.getByRole("button", { name: "Create the draft" }).click();

      await expectHeading(page, "Synthetic Blocked Intern");
      await expect(
        nextAction(page).getByText("Publishing is blocked", { exact: true })
      ).toBeVisible();
      await expect(
        nextAction(page).getByText(
          "The Company Auditor is still reviewing the company registration."
        )
      ).toBeVisible();
      await expect(
        nextAction(page).getByText("What clears the block")
      ).toBeVisible();
      await expect(
        nextAction(page).getByRole("button", { name: "Publish the posting" })
      ).toBeDisabled();
      // The draft stays in the list.
      await page.getByRole("link", { name: "Back to the postings" }).click();
      await expect(
        page.getByText("Synthetic Blocked Intern").first()
      ).toBeVisible();
    } finally {
      await restoreCompanyRegistrationReview(decided);
    }
  });

  test("the first application explains the lock and the work that remains", async ({
    page,
  }) => {
    await actAs(page, rows.email);
    await openPage(page, `/employer/postings/${rows.lockedPostingId}`);
    await expectHeading(page, "Synthetic Data Intern");

    await expect(
      page.getByText("What you can still do", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("The first application locks the edit.", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Answer the applications that arrived.")
    ).toBeVisible();
    await expect(
      page.getByText("Close the posting with a reason.", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Open a new posting for a new period.", { exact: true })
    ).toBeVisible();
    // The fields stay closed to an edit.
    await expect(page.locator("#edit-title")).toBeDisabled();
  });

  test("the hosted students stay in the company scope", async ({ page }) => {
    await actAs(page, rows.email);
    await page.goto("/employer/placements");
    await expectHeading(page, "Hosted students");

    await expect(
      page.getByText(rows.hostedStudentName, { exact: true }).first()
    ).toBeVisible();
    // Another company holds its own rows. None of them reach this screen.
    await expect(page.getByText("Maria Clara Santos")).toHaveCount(0);
    await expect(page.getByText("Lito Mendoza")).toHaveCount(0);

    // The other company reads no row of this company either.
    await actAs(page, otherCompanyEmail);
    await page.goto("/employer/placements");
    await expect(page.getByText("No student yet")).toBeVisible();
    await expect(
      page.getByText(rows.hostedStudentName, { exact: true })
    ).toHaveCount(0);
  });
});

test.describe("the application cache", () => {
  test("a no-op keeps the saved state and sends no refresh", async ({
    page,
  }) => {
    await actAs(page, rows.email);
    await openPage(page, `/employer/applications/${rows.offerApplicationId}`);
    await expect(
      nextAction(page).getByText("In review", { exact: true })
    ).toBeVisible();

    const reads: string[] = [];
    page.on("request", (request) => {
      const urlPath = new URL(request.url()).pathname;
      if (
        request.method() === "GET" &&
        urlPath === `/employer/data/applications/${rows.offerApplicationId}`
      ) {
        reads.push(urlPath);
      }
    });

    // The record already holds this state. The answer must stay quiet.
    await page.locator("#review-status").selectOption("under_review");
    await page.getByRole("button", { name: "Save the state" }).click();
    await expect(
      page.getByText("The application state is already saved.")
    ).toBeVisible();
    expect(reads).toEqual([]);
    await expect(
      nextAction(page).getByText("In review", { exact: true })
    ).toBeVisible();
  });

  test("a lost write rolls the optimistic state back", async ({ page }) => {
    await actAs(page, rows.email);
    await openPage(page, `/employer/applications/${rows.offerApplicationId}`);
    await expect(
      nextAction(page).getByText("In review", { exact: true })
    ).toBeVisible();

    const release = Promise.withResolvers<undefined>();
    await page.route(
      /\/employer\/applications\/[^/]+\?\/review$/u,
      async (route) => {
        await release.promise;
        await route.abort();
      },
      { times: 1 }
    );

    await page.locator("#review-status").selectOption("shortlisted");
    await page.getByRole("button", { name: "Save the state" }).click();
    // The next action changes before the answer arrives.
    await expect(
      nextAction(page).getByText("Record the interview or send one offer.")
    ).toBeVisible();
    release.resolve(undefined);
    await expect(
      nextAction(page).getByText("In review", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("The answer result is unknown", { exact: true })
    ).toBeVisible();

    await page.getByRole("button", { name: "Check the state" }).click();
    await expect(
      page.getByText("The answer result is unknown", { exact: true })
    ).toHaveCount(0);
    await expect(
      nextAction(page).getByText("In review", { exact: true })
    ).toBeVisible();
  });
});

test.describe("the employer screens on a phone and a keyboard", () => {
  test("the offer control keeps a 44 pixel target at 320 pixels", async ({
    page,
  }) => {
    await actAs(page, rows.email);
    await page.setViewportSize({ width: 320, height: 720 });

    await openPage(page, `/employer/postings/${rows.draftPostingId}`);
    await expectHeading(page, "Synthetic Support Intern");
    expect(await scrollWidthOf(page)).toBeLessThanOrEqual(320);
    const publish = nextAction(page).getByRole("button", {
      name: "Publish the posting",
    });
    const publishBox = await publish.boundingBox();
    expect(publishBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await openPage(page, `/employer/applications/${rows.rejectApplicationId}`);
    expect(await scrollWidthOf(page)).toBeLessThanOrEqual(320);
    const send = page.getByRole("button", { name: "Send the offer" });
    const sendBox = await send.boundingBox();
    expect(sendBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  });

  test("the keyboard reaches the offer control and its confirm", async ({
    page,
  }) => {
    await actAs(page, rows.email);
    await openPage(page, `/employer/applications/${rows.rejectApplicationId}`);

    const send = page.getByRole("button", { name: "Send the offer" });
    await send.focus();
    await expect(send).toBeFocused();
    const ring = await send.evaluate((node) => {
      const style = getComputedStyle(node);
      return { outline: style.outlineStyle, shadow: style.boxShadow };
    });
    expect(ring.outline !== "none" || ring.shadow !== "none").toBe(true);

    // Without a deadline the screen states the missing answer, not a dialog.
    await expect(async () => {
      await send.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByText("Pick the answer deadline before you send the offer.")
      ).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    await expect(page.getByRole("alertdialog")).toHaveCount(0);

    // The dialog opens on Enter and cancelling returns the keyboard here.
    await page.getByLabel("Answer deadline").fill(offerDeadline);
    const dialog = page.getByRole("alertdialog");
    await expect(async () => {
      await send.focus();
      await page.keyboard.press("Enter");
      await expect(dialog).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(send).toBeFocused();
  });

  test("the next action word keeps WCAG AA contrast in both themes", async ({
    page,
  }) => {
    await actAs(page, rows.email);
    await openPage(page, `/employer/applications/${rows.offerApplicationId}`);
    await expect(nextAction(page).getByText("In review")).toBeVisible();

    const light = await colorsOf(page, "In review");
    expect(contrastRatio(light.text, light.fill)).toBeGreaterThanOrEqual(4.5);

    await page.addInitScript(() => {
      document.documentElement.classList.add("dark");
    });
    await page.reload();
    await expect(nextAction(page).getByText("In review")).toBeVisible();
    const dark = await colorsOf(page, "In review");
    expect(contrastRatio(dark.text, dark.fill)).toBeGreaterThanOrEqual(4.5);
  });
});
test.describe("the employer application actions", () => {
  test("the next action moves from review to one named offer", async ({
    page,
  }) => {
    await actAs(page, rows.email);
    await openPage(page, `/employer/applications/${rows.offerApplicationId}`);
    await expectHeading(page, rows.offerStudentName);

    // The screen names one next action for the current state.
    await expect(nextAction(page).getByText("In review")).toBeVisible();
    await expect(
      nextAction(page).getByText("Review the application.", { exact: true })
    ).toBeVisible();

    await page.locator("#review-status").selectOption("shortlisted");
    await page.getByRole("button", { name: "Save the state" }).click();
    await expect(
      nextAction(page).getByText("Record the interview or send one offer.")
    ).toBeVisible();

    // A lost connection reports the unknown result and sends no offer.
    await page.route(
      (url) =>
        url.pathname === `/employer/applications/${rows.offerApplicationId}` &&
        url.search === "?/offer",
      (route) => route.abort("failed")
    );
    await page.getByLabel("Answer deadline").fill(offerDeadline);
    await clickUntilDialog(
      page,
      page.getByRole("button", { name: "Send the offer" }),
      page.getByRole("alertdialog")
    );
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Send the offer" })
      .click();
    await expect(
      page.getByText("The answer result is unknown", { exact: true })
    ).toBeVisible();
    // The offer is not open, because the request never reached the server.
    await expect(nextAction(page).getByText("Offer open")).toHaveCount(0);

    // The check reads the record again and finds no offer.
    await page.getByRole("button", { name: "Check the state" }).click();
    await expect(
      page.getByText("The answer result is unknown", { exact: true })
    ).toHaveCount(0);
    await expect(
      nextAction(page).getByText("Record the interview or send one offer.")
    ).toBeVisible();

    await page.unrouteAll({ behavior: "ignoreErrors" });

    // The second send names the record and the effect, then records one offer.
    const dialog = page.getByRole("alertdialog");
    await clickUntilDialog(
      page,
      page.getByRole("button", { name: "Send the offer" }),
      dialog
    );
    await expect(dialog).toContainText("Send this offer?");
    await expect(dialog).toContainText(rows.offerStudentName);
    await expect(dialog).toContainText("Synthetic Data Intern");
    await expect(dialog).toContainText(rows.companyName);
    await expect(dialog).toContainText(offerDeadlineText);
    await expect(dialog).toContainText("not clearance to start OJT");
    await dialog.getByRole("button", { name: "Send the offer" }).click();

    await expect(nextAction(page).getByText("Offer open")).toBeVisible();
    await expect(
      nextAction(page).getByText("Wait for the student answer.")
    ).toBeVisible();
    await expect(
      nextAction(page).getByText(`Answer by ${offerDeadlineText}`).first()
    ).toBeVisible();
  });

  test("the reject confirm needs the record and a reason", async ({ page }) => {
    await actAs(page, rows.email);
    await openPage(page, `/employer/applications/${rows.rejectApplicationId}`);
    await expectHeading(page, rows.rejectStudentName);

    await expect(nextAction(page).getByText("New")).toBeVisible();
    const dialog = page.getByRole("alertdialog");
    await clickUntilDialog(
      page,
      page.getByRole("button", { name: "Reject the application", exact: true }),
      dialog
    );
    await expect(dialog).toContainText("Reject this application?");
    await expect(dialog).toContainText(rows.rejectStudentName);
    await expect(dialog).toContainText("You cannot undo it.");
    // The confirm waits for the reason that the student reads.
    await expect(
      dialog.getByRole("button", { name: "Reject the application" })
    ).toBeDisabled();
    await expect(dialog.getByRole("status")).toHaveText(
      "Enter a reason to continue."
    );

    await dialog
      .getByLabel("Reason for the student")
      .fill("The schedule does not match the school term.");
    await dialog
      .getByRole("button", { name: "Reject the application" })
      .click();

    await expect(
      nextAction(page).getByText("This application is closed.")
    ).toBeVisible();
    await expect(page.getByText("Reason on record")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Save the state" })
    ).toHaveCount(0);
  });
});

/**
 * The pull request evidence. Set ISSUE40_SHOTS=1 to write one image for each
 * state, and ISSUE40_PHASE to "before" or "after" to pair the two runs.
 * The block reads no new screen text, so the same block captures the screen
 * from before this ticket.
 */
const evidenceDir = path.join(repositoryRoot, "tmp", "issue-40-evidence");

const shotOf = async (
  page: Page,
  name: string,
  width: number
): Promise<void> => {
  await page.setViewportSize({ height: 1600, width });
  await page.screenshot({
    fullPage: true,
    path: path.join(
      evidenceDir,
      `${process.env["ISSUE40_PHASE"] ?? "after"}-${name}.png`
    ),
  });
};

const captureStates = (device: { name: string; width: number }): void => {
  test(`the kept opening on a ${device.name} screen`, async ({ page }) => {
    await actAs(page, rows.email);
    await openPage(page, "/employer/postings");
    await expectHeading(page, "Postings");
    await page.getByLabel("Program").selectOption({ index: 1 });
    await page.getByLabel("Title").fill("Synthetic Lab Intern");
    await page.getByLabel("Description").fill("Too short.");
    await page.getByLabel("Place").fill("Quezon City");
    await page.getByLabel("Slots").fill("2");
    await page.getByLabel("Starts").fill("2026-12-01");
    await page.getByLabel("Ends").fill("2027-03-01");
    await page.getByLabel("Application deadline").fill("2026-11-30");
    await page.getByRole("button", { name: "Create the draft" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("Synthetic Lab Intern");
    await shotOf(page, `kept-opening-${device.name}`, device.width);
  });

  test(`the blocked publish on a ${device.name} screen`, async ({ page }) => {
    await actAs(page, rows.email);
    await expirePostingDeadline(rows.draftPostingId);
    try {
      await openPage(page, `/employer/postings/${rows.draftPostingId}`);
      await expectHeading(page, "Synthetic Support Intern");
      await shotOf(page, `publish-blocked-${device.name}`, device.width);
    } finally {
      await restorePostingDeadline(rows.draftPostingId);
    }
  });

  test(`the locked opening on a ${device.name} screen`, async ({ page }) => {
    await actAs(page, rows.email);
    await openPage(page, `/employer/postings/${rows.lockedPostingId}`);
    await expectHeading(page, "Synthetic Data Intern");
    await shotOf(page, `edit-locked-${device.name}`, device.width);
  });

  test(`the next application action on a ${device.name} screen`, async ({
    page,
  }) => {
    await actAs(page, rows.email);
    await openPage(page, `/employer/applications/${rows.offerApplicationId}`);
    await expectHeading(page, rows.offerStudentName);
    await shotOf(page, `next-action-${device.name}`, device.width);
  });
};

test.describe("the before and after states for the pull request", () => {
  test.skip(
    !process.env["ISSUE40_SHOTS"],
    "Set ISSUE40_SHOTS=1 to write the screenshots."
  );

  test.beforeAll(() => {
    mkdirSync(evidenceDir, { recursive: true });
  });

  captureStates({ name: "desktop", width: 1280 });
  captureStates({ name: "phone", width: 390 });
});
