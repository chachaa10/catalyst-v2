/**
 * Issue #33: the saved initial folder draft.
 * Marco keeps partial outside company work on his account. The draft never
 * lives in browser storage, and a restored draft never sends on its own.
 */
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { fixtures } from "./fixtures";
import { expectHeading } from "./journeys";
import { actAs } from "./session";

const isSaveDraftRequest = (url: URL) =>
  url.pathname === "/student/placement" && url.search === "?/saveDraft";

const pdf = (name: string) => ({
  buffer: Buffer.from(
    "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"
  ),
  mimeType: "application/pdf",
  name,
});

/** No file body or file name may sit in shared browser storage. */
const expectNoFileInBrowserStorage = async (page: Page): Promise<void> => {
  const stored = await page.evaluate(() => ({
    local: JSON.stringify({ ...localStorage }),
    session: JSON.stringify({ ...sessionStorage }),
  }));
  for (const value of Object.values(stored)) {
    expect(value).not.toContain("acceptance.pdf");
    expect(value).not.toContain("%PDF");
  }
};

test("the draft saves partial work on a phone and offers Undo", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await actAs(page, fixtures().students.marco.email);
  await page.setViewportSize({ height: 800, width: 320 });
  await page.goto("/student/placement");
  await expectHeading(page, "Initial folder");

  // Marco holds no accepted offer, so the outside route is the open choice.
  await expect(
    page.getByRole("radio", { name: /Outside company/u })
  ).toBeChecked();
  await page.getByLabel("Outside company name").fill("Mabini Trading");
  await page
    .locator('input[name="companyAcceptance"]')
    .setInputFiles(pdf("acceptance.pdf"));

  // A lost connection explains the unsaved work and keeps the entries.
  await page.route(isSaveDraftRequest, (route) => route.abort("failed"));
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(
    page.getByText("The draft is not saved", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText(
      "Your entries stay in this tab until you close it. Save the draft again when the connection returns. Nothing was sent."
    )
  ).toBeVisible();
  await expect(page.getByLabel("Outside company name")).toHaveValue(
    "Mabini Trading"
  );
  await expect(page.getByText("acceptance.pdf")).toBeVisible();
  // No draft status appears before the server answers.
  await expect(page.getByTestId("draft-status")).toHaveCount(0);

  // The next save reaches the server. Only now the screen says "Draft saved".
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByTestId("draft-status")).toContainText("Draft saved");
  await expect(page.getByText("Saved in your draft")).toBeVisible();
  await expect(page.getByText("acceptance.pdf")).toBeVisible();

  // The saved work sits on the account, not in shared browser storage.
  await expectNoFileInBrowserStorage(page);

  // The one column fits a 320 CSS pixel screen.
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    )
  ).toBe(false);

  // An unsent removal keeps Undo beside the form.
  await page.getByRole("button", { name: "Remove acceptance.pdf" }).click();
  await expect(
    page.getByText("acceptance.pdf removed. It is not sent.")
  ).toBeVisible();
  await expect(page.getByText("Saved in your draft")).toHaveCount(0);

  const send = page.getByRole("button", { name: "Send the full folder" });
  const undoNotice = page.getByText("acceptance.pdf removed. It is not sent.");
  const expectSendReceivesPointer = async (viewport: {
    height: number;
    width: number;
  }) => {
    await page.setViewportSize(viewport);
    await send.evaluate((button) => button.scrollIntoView({ block: "end" }));
    await expect(undoNotice).toBeInViewport();
    const capture = process.env["E2E_FOLDER_UNDO_CAPTURE"];
    if (capture) {
      await page.screenshot({ path: `${capture}-${viewport.width}.png` });
    }
    const sendReceivesPointer = await send.evaluate((button) => {
      const { height, left, top, width } = button.getBoundingClientRect();
      return button.contains(
        document.elementFromPoint(left + width / 2, top + height / 2)
      );
    });
    expect(sendReceivesPointer, `Send on a ${viewport.width}px phone`).toBe(
      true
    );
  };
  await expectSendReceivesPointer({ height: 800, width: 320 });
  await expectSendReceivesPointer({ height: 844, width: 390 });
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Saved in your draft")).toBeVisible();
  await expect(page.getByText("acceptance.pdf")).toBeVisible();
  await expectNoFileInBrowserStorage(page);
});

test("a saved draft returns after sign-in and never replays the send", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ height: 800, width: 1280 });

  // The session ends. The guarded route sends Marco to the sign-in screen.
  await actAs(page, fixtures().students.marco.email);
  await page.context().clearCookies();
  await page.goto("/student/placement");
  await expect(page).toHaveURL(/\/login/u);

  // Marco signs in again. The last confirmed draft comes back from the server.
  await actAs(page, fixtures().students.marco.email);
  await page.goto("/student/placement");
  await expectHeading(page, "Initial folder");
  await expect(page.getByText("Draft restored", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Outside company name")).toHaveValue(
    "Mabini Trading"
  );
  await expect(page.getByText("Saved in your draft")).toBeVisible();
  await expect(page.getByText("acceptance.pdf")).toBeVisible();
  await expect(page.getByTestId("draft-status")).toContainText("Draft saved");

  // The restore never sends. The adviser holds no folder yet.
  await expect(page.getByText("Send receipt", { exact: true })).toHaveCount(0);
  await expect(
    page.getByText("The folder is with your adviser", { exact: true })
  ).toHaveCount(0);
  await expectNoFileInBrowserStorage(page);

  // The keyboard reaches the saved work in reading order.
  await page.getByLabel("Outside company name").focus();
  await expect(page.getByLabel("Outside company name")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Outside company address")).toBeFocused();

  // The saved file stays. Marco adds the last two papers and sends one folder.
  await page.getByLabel("Outside company address").fill("9 Mabini Street");
  await page.locator('input[name="memorandum"]').setInputFiles(pdf("moa.pdf"));
  await page
    .locator('input[name="statementOfCoResponsibility"]')
    .setInputFiles(pdf("scr.pdf"));
  await page.getByRole("button", { name: "Send the full folder" }).click();

  await expect(page.getByText("Send receipt", { exact: true })).toBeVisible();
  await expect(page.getByText("Mabini Trading", { exact: true })).toBeVisible();
  // The receipt names each file. The folder history keeps the same names.
  await expect(page.getByText("acceptance.pdf").first()).toBeVisible();
  await expect(page.getByText("moa.pdf").first()).toBeVisible();
  await expect(page.getByText("scr.pdf").first()).toBeVisible();
  await expect(
    page.getByText("Do not start OJT yet", { exact: true })
  ).toBeVisible();

  // The sent folder leaves no draft behind, so a later visit cannot resend it.
  await page.reload();
  await expect(page.getByText("Send receipt", { exact: true })).toBeVisible();
  await expect(page.getByTestId("draft-status")).toHaveCount(0);
  await expect(page.getByText("Draft restored", { exact: true })).toHaveCount(
    0
  );
  await expect(
    page.getByRole("button", { name: "Send the full folder" })
  ).toHaveCount(0);
});
