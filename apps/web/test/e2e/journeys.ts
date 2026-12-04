import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { sectionOfPath } from "@/lib/navigation/work-nav";

export const navGroups = [
  "Home",
  "School setup",
  "People",
  "Companies",
  "Records",
] as const;

export const expectNavGroups = async (page: Page) => {
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  const nav = page.getByRole("navigation", { name: "Admin navigation" });
  await expect(nav).toBeVisible();

  const labels = await nav
    .locator("li[data-group] > a, li[data-group] > button")
    .allTextContents();

  expect(labels.map((label) => label.trim())).toEqual([...navGroups]);
};

export const expectCurrentItem = async (page: Page) => {
  const nav = page.getByRole("navigation", { name: "Admin navigation" });

  const current = nav.locator("a[aria-current]");
  await expect(current, "one current nav destination").toHaveCount(1);
  const href = (await current.getAttribute("href")) ?? "";
  const { pathname } = new URL(page.url());

  const sectionHref = sectionOfPath("admin", pathname)?.href ?? "/admin";
  expect([sectionHref, pathname], `${pathname} marks one place`).toContain(
    href
  );
};

export const expectShell = async (page: Page) => {
  await expectNavGroups(page);
  await expectCurrentItem(page);
};

export const expectHeading = async (
  page: Page,
  name: string,
  options: { hydrated?: boolean } = {}
) => {
  if (options.hydrated !== false) {
    await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  }

  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
};

export const expectAnnouncement = async (page: Page, text: string | RegExp) => {
  await expect(
    page.locator('main [role="status"]').filter({ hasText: /\S/u }).first()
  ).toHaveText(text);
};

export const expectReasonDialog = async (
  page: Page,
  title: string,
  confirmLabel: string
) => {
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
