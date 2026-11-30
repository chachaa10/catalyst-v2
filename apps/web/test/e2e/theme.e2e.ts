import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

const darkClass = /\bdark\b/u;

const openAccountMenu = async (trigger: Locator): Promise<void> => {
  // The server renders the trigger before hydration attaches its key handler.
  await expect(async () => {
    if ((await trigger.getAttribute("aria-expanded")) !== "true") {
      await trigger.press("Enter");
    }
    await expect(trigger).toHaveAttribute("aria-expanded", "true", {
      timeout: 500,
    });
  }).toPass({ timeout: 10_000 });
};

test("the theme follows the system when there is no manual preference", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/admin");
  const root = page.locator("html");
  await expect(root).not.toHaveClass(darkClass);

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveClass(darkClass);
  await expect(root).toHaveCSS("color-scheme", "dark");
  await page.getByRole("button", { name: "Account menu" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Use light mode" })
  ).toBeVisible();
});

test.describe("sign-in appearance", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the sign-in panel follows both emulated color schemes", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/login");
    const root = page.locator("html");
    const panel = page.getByRole("main");
    await expect(panel).toHaveCSS("background-color", "rgb(255, 255, 255)");

    await page.emulateMedia({ colorScheme: "dark" });
    await expect(root).toHaveClass(darkClass);
    await expect(panel).toHaveCSS("background-color", "rgb(21, 31, 46)");
    await expect(panel.getByRole("heading", { level: 1 })).toHaveCSS(
      "color",
      "rgb(241, 245, 249)"
    );

    await page.emulateMedia({ colorScheme: "light" });
    await expect(root).not.toHaveClass(darkClass);
    await expect(panel).toHaveCSS("background-color", "rgb(255, 255, 255)");
  });
});

test("the account menu saves the manual theme and lets the system take over again", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/admin");
  const root = page.locator("html");
  const menu = page.getByRole("button", { name: "Account menu" });

  await openAccountMenu(menu);
  await page.getByRole("menuitem", { name: "Use dark mode" }).press("Enter");
  await expect(root).toHaveClass(darkClass);
  await expect(root).toHaveCSS("color-scheme", "dark");
  await page.reload();
  await expect(root).toHaveClass(darkClass);
  await expect(root).toHaveCSS("color-scheme", "dark");

  await openAccountMenu(menu);
  await page.getByRole("menuitem", { name: "Use system setting" }).click();
  await expect(root).not.toHaveClass(darkClass);
  await page.reload();
  await expect(root).not.toHaveClass(darkClass);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveClass(darkClass);
});
