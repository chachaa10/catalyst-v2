import { expect, test } from "@playwright/test";

test("a missing page keeps its status and offers a way home", async ({
  page,
}) => {
  await page.context().clearCookies();
  await page.setViewportSize({ height: 720, width: 320 });
  const response = await page.goto("/catalyst-missing-page");

  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle("Page not found | Catalyst");
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Page not found"
  );
  await expect(page.getByText("Error 404", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);

  const home = page.getByRole("link", { name: "Go to Catalyst home" });
  await page.keyboard.press("Tab");
  await expect(home).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/");
});
