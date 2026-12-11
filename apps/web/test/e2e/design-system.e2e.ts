import { expect, test } from "./test";

// The /design-system route is dev-only by design (see ADR 0003). The main
// Playwright config serves a production build where the route 404s, so this
// spec skips there. Run it against the vite dev server with a config whose
// baseURL points at the dev server.
test("design system renders and demos work", async ({ page }) => {
	const response = await page.goto("/design-system");
	test.skip(response?.status() === 404, "design-system route is dev-only");

	await expect(
		page.getByRole("heading", { name: "Catalyst Design System" }),
	).toBeVisible();
	await expect(page.getByText("Color tokens", { exact: true })).toBeVisible();
	await expect(
		page.getByText("button — variants", { exact: true }),
	).toBeVisible();
	await expect(
		page.getByText("form demo — settle + sonner", { exact: true }),
	).toBeVisible();

	const toggle = page.getByRole("button", { name: "Toggle theme" });
	await toggle.click();
	await expect(page.locator("html")).toHaveClass(/dark/u);
	await toggle.click();
	await expect(page.locator("html")).not.toHaveClass(/dark/u);

	await page.getByLabel("Name", { exact: true }).fill("");
	await page.getByRole("button", { name: "Save", exact: true }).click();
	await expect(page.getByText("Name is required.").first()).toBeVisible();

	await page.getByLabel("Name", { exact: true }).fill("Juan Dela Cruz");
	await page.getByRole("button", { name: "Save", exact: true }).click();
	await expect(page.getByText("Saved Juan Dela Cruz").first()).toBeVisible();

	await page.getByRole("button", { name: "Edit profile" }).first().click();
	await expect(
		page.getByRole("heading", { name: "Edit profile" }).last(),
	).toBeVisible();
	await page.keyboard.press("Escape");
});
