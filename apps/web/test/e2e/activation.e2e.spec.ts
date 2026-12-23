import { expect, test } from "@playwright/test";

test("an invalid invitation cannot activate an account", async ({ page }) => {
  await page.goto("/activate?token=expired");
  await expect(
    page.getByRole("heading", { name: "Activate your account" })
  ).toBeVisible();
  await page.locator("#password").fill("Example1234!");
  await page.locator("#confirmPassword").fill("Example1234!");
  await page.getByRole("button", { name: "Activate account" }).click();
  await expect(
    page.getByRole("heading", { name: "Invitation unavailable" })
  ).toBeVisible();
});
