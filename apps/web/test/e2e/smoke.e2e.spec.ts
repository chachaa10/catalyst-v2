import { expect, test } from "./rate-limit.fixture";

test("catalog navigation loads the actions section", async ({ page }) => {
  await page.goto("/design-system", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");

  await expect(
    page.getByRole("heading", { name: "Design system" })
  ).toBeVisible();
  await expect(page.getByText("Color tokens", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Actions", exact: true }).click();

  await expect(page).toHaveURL(/#actions$/u);
  await expect(
    page.getByRole("heading", { name: "Actions", exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("Buttons and toggles.", { exact: false })
  ).toBeVisible();
});

test("theme toggle switches dark mode", async ({ page }) => {
  await page.goto("/design-system", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");

  const toggle = page.getByRole("button", { name: "Toggle theme" });
  const root = page.locator("html");

  await toggle.click();
  await expect(root).toHaveClass(/dark/u);

  await toggle.click();
  await expect(root).not.toHaveClass(/dark/u);
});

test("form demo validates and saves through remote function", async ({
  page,
}) => {
  await page.goto("/design-system", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");

  const name = page.getByLabel("Name", { exact: true });

  await name.fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("Name is required.", { exact: true })
  ).toBeVisible();

  await name.fill("Juan Dela Cruz");
  await expect(name).toHaveValue("Juan Dela Cruz");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved Juan Dela Cruz")).toBeVisible();
});
