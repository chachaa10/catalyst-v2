/**
 * The shell assertions. The admin sidebar holds the five work destinations of
 * ticket #42: Home, School setup, People, Companies, Records.
 */
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { sectionOfPath } from "../../src/lib/navigation/work-nav";

export const navGroups = [
  "Home",
  "School setup",
  "People",
  "Companies",
  "Records",
] as const;

/** Every screen sits under the sidebar with its five destinations. */
export const expectNavGroups = async (page: Page): Promise<void> => {
  const nav = page.getByRole("navigation", { name: "Admin navigation" });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole("link")).toHaveText([...navGroups]);
};

/** The sidebar marks the section that holds the open screen. */
export const expectCurrentItem = async (page: Page): Promise<void> => {
  const nav = page.getByRole("navigation", { name: "Admin navigation" });
  const current = nav.locator('a[aria-current="page"]');
  await expect(current, "one current nav destination").toHaveCount(1);
  const href = (await current.getAttribute("href")) ?? "";
  const { pathname } = new URL(page.url());
  expect(href, `${pathname} marks one section`).toBe(
    sectionOfPath("admin", pathname)?.href ?? "/admin"
  );
};

export const expectShell = async (page: Page): Promise<void> => {
  await expectNavGroups(page);
  await expectCurrentItem(page);
};

export const expectHeading = async (
  page: Page,
  name: string
): Promise<void> => {
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
};

/** The screen announces its result in the first live region on the page. */
export const expectAnnouncement = async (
  page: Page,
  text: string | RegExp
): Promise<void> => {
  await expect(page.locator('[role="status"]').first()).toHaveText(text);
};

/**
 * Open a confirm dialog and assert the control that waits for the reason.
 * The confirm button stays disabled, and the dialog announces why.
 */
export const expectReasonDialog = async (
  page: Page,
  title: string,
  confirmLabel: string
): Promise<void> => {
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(title);
  await expect(
    dialog.getByRole("button", { name: confirmLabel })
  ).toBeDisabled();
  await expect(dialog.getByRole("status")).toHaveText(
    "Enter a reason to continue."
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
};
