import { expect, test } from "./test";
import type { Locator, Page } from "@playwright/test";

// Drag-and-drop column reordering for the flexible table demo on the
// dev-only /design-system route (see ADR 0003). Uses real mouse input so
// Chromium runs the genuine HTML5 drag pipeline. Like design-system.e2e.ts
// this skips under the production config where the route 404s; run it
// against a dev/harness server with baseURL pointing at it.

const card = (page: Page) =>
	page.locator("div.rounded-lg.border", { hasText: "flexible table" }).first();

const columnOrder = async (scope: Locator): Promise<string[]> =>
	(await scope.locator("th[data-flex-col]").allInnerTexts()).map((t) => t.trim().split("\n")[0] ?? "");

const INITIAL_ORDER = ["", "Title", "Company", "Program", "Status", "Applicants", "Posted"];

async function gotoTable(page: Page): Promise<Locator> {
	const response = await page.goto("/design-system");
	test.skip(response?.status() === 404, "design-system route is dev-only");
	const table = card(page);
	await expect(table).toBeVisible();
	await table.scrollIntoViewIfNeeded();
	await page.waitForTimeout(500);
	return table;
}

/** Real mouse drag: down on the source header, stepped moves, up on the target. */
async function realDrag(page: Page, scope: Locator, fromId: string, toId: string, toFraction = 0.5) {
	const fromBox = await scope.locator(`th[data-flex-col="${fromId}"]`).boundingBox();
	const toBox = await scope.locator(`th[data-flex-col="${toId}"]`).boundingBox();
	if (!fromBox || !toBox) throw new Error("header box not found");
	const from = { x: fromBox.x + fromBox.width / 2, y: fromBox.y + fromBox.height / 2 };
	const to = { x: toBox.x + toBox.width * toFraction, y: toBox.y + toBox.height / 2 };
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	const steps = 24;
	for (let i = 1; i <= steps; i++) {
		await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
		await page.waitForTimeout(30);
	}
	await page.waitForTimeout(250);
	await page.mouse.up();
	await page.waitForTimeout(500);
}

/** Fast flick: one-jump move and immediate release, like a hurried user drag. */
async function jumpDrag(page: Page, scope: Locator, fromId: string, toId: string, toFraction = 0.75, settleMs = 600) {
	const fromBox = await scope.locator(`th[data-flex-col="${fromId}"]`).boundingBox();
	const toBox = await scope.locator(`th[data-flex-col="${toId}"]`).boundingBox();
	if (!fromBox || !toBox) throw new Error("header box not found");
	const from = { x: fromBox.x + fromBox.width / 2, y: fromBox.y + fromBox.height / 2 };
	const to = { x: toBox.x + toBox.width * toFraction, y: toBox.y + toBox.height / 2 };
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(to.x, to.y);
	await page.mouse.up();
	await page.waitForTimeout(settleMs);
}

test("dragging to the right half of a header inserts after it", async ({ page }) => {
	const table = await gotoTable(page);
	await realDrag(page, table, "title", "company", 0.75);
	await expect.poll(() => columnOrder(table)).toEqual([
		"",
		"Company",
		"Title",
		"Program",
		"Status",
		"Applicants",
		"Posted",
	]);
});

test("dragging to the left half of a header inserts before it", async ({ page }) => {
	const table = await gotoTable(page);
	await realDrag(page, table, "applicants", "program", 0.25);
	await expect.poll(() => columnOrder(table)).toEqual([
		"",
		"Title",
		"Company",
		"Applicants",
		"Program",
		"Status",
		"Posted",
	]);
});

test("sequential drags accumulate instead of resetting the order", async ({ page }) => {
	const table = await gotoTable(page);
	await realDrag(page, table, "title", "company", 0.75);
	await expect.poll(() => columnOrder(table)).toEqual([
		"",
		"Company",
		"Title",
		"Program",
		"Status",
		"Applicants",
		"Posted",
	]);
	await realDrag(page, table, "program", "applicants", 0.25);
	await expect.poll(() => columnOrder(table)).toEqual([
		"",
		"Company",
		"Title",
		"Status",
		"Applicants",
		"Program",
		"Posted",
	]);
});

test("clicking the title does not sort or reorder", async ({ page }) => {
	const table = await gotoTable(page);
	await table.locator('th[data-flex-col="title"] span', { hasText: "Title" }).first().click();
	await page.waitForTimeout(500);
	expect(await columnOrder(table)).toEqual(INITIAL_ORDER);
	await expect(table.locator('th[data-flex-col="title"]')).toHaveAttribute("aria-sort", "none");
	await expect(table.locator("tbody tr").first()).toContainText("Frontend intern");
});

test("dragging a column does not sort it", async ({ page }) => {
	const table = await gotoTable(page);
	await jumpDrag(page, table, "title", "company", 0.75);
	await expect.poll(() => columnOrder(table)).toEqual([
		"",
		"Company",
		"Title",
		"Program",
		"Status",
		"Applicants",
		"Posted",
	]);
	await expect(table.locator('th[data-flex-col="title"]')).toHaveAttribute("aria-sort", "none");
	await expect(table.locator('th[data-flex-col="company"]')).toHaveAttribute("aria-sort", "none");
});

test("chevron menu still opens without reordering", async ({ page }) => {
	const table = await gotoTable(page);
	await table.getByRole("button", { name: "Column options for company" }).click();
	await expect(page.getByRole("menuitem", { name: /Sort ascending/u })).toBeVisible();
	await page.keyboard.press("Escape");
	expect(await columnOrder(table)).toEqual(INITIAL_ORDER);
});

test("drop on the select header is ignored", async ({ page }) => {
	const table = await gotoTable(page);
	await realDrag(page, table, "posted", "select");
	expect(await columnOrder(table)).toEqual(INITIAL_ORDER);
});

test("drop on the same column is a no-op", async ({ page }) => {
	const table = await gotoTable(page);
	await realDrag(page, table, "company", "company");
	expect(await columnOrder(table)).toEqual(INITIAL_ORDER);
});

test("dragging out of the table cancels cleanly", async ({ page }) => {
	const table = await gotoTable(page);
	const box = await table.locator('th[data-flex-col="status"]').boundingBox();
	if (!box) throw new Error("status header not found");
	const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	for (let i = 1; i <= 16; i++) {
		await page.mouse.move(from.x, from.y + i * 18);
		await page.waitForTimeout(25);
	}
	await page.mouse.up();
	await page.waitForTimeout(500);
	expect(await columnOrder(table)).toEqual(INITIAL_ORDER);
	await expect(table.locator("th.outline-dashed")).toHaveCount(0);
});

test("single-jump fast drag lands where the pointer is released", async ({ page }) => {
	const table = await gotoTable(page);
	await jumpDrag(page, table, "title", "company", 0.75);
	await expect.poll(() => columnOrder(table)).toEqual([
		"",
		"Company",
		"Title",
		"Program",
		"Status",
		"Applicants",
		"Posted",
	]);
});

test("drop highlight tracks a fast-moving pointer", async ({ page }) => {
	const table = await gotoTable(page);
	const fromBox = await table.locator('th[data-flex-col="title"]').boundingBox();
	const toBox = await table.locator('th[data-flex-col="applicants"]').boundingBox();
	if (!fromBox || !toBox) throw new Error("header box not found");
	await page.mouse.move(fromBox.x + fromBox.width / 2, fromBox.y + fromBox.height / 2);
	await page.mouse.down();
	await page.mouse.move(toBox.x + toBox.width * 0.75, toBox.y + toBox.height / 2);
	await expect
		.poll(async () =>
			table.locator("th.outline-dashed").evaluateAll((els) => els[0]?.getAttribute("data-flex-col") ?? null),
		)
		.toBe("applicants");
	await page.mouse.up();
	await page.waitForTimeout(600);
	await expect.poll(() => columnOrder(table)).toEqual([
		"",
		"Company",
		"Program",
		"Status",
		"Applicants",
		"Title",
		"Posted",
	]);
});

test("rapid sequential fast drags accumulate with no leftover transforms", async ({ page }) => {
	const table = await gotoTable(page);
	await jumpDrag(page, table, "title", "company", 0.75, 0);
	await jumpDrag(page, table, "program", "applicants", 0.25, 0);
	await expect.poll(() => columnOrder(table)).toEqual([
		"",
		"Company",
		"Title",
		"Status",
		"Applicants",
		"Program",
		"Posted",
	]);
	await page.waitForTimeout(600);
	const transforms = await table.locator("th[data-flex-col]").evaluateAll((els) =>
		els.map((el) => (el instanceof HTMLElement ? el.style.transform : "")),
	);
	expect(transforms.every((t) => !t)).toBe(true);
});

test("dragging Status onto Company lands Status in Company's slot", async ({ page }) => {
	const table = await gotoTable(page);
	await realDrag(page, table, "status", "company", 0.25);
	await expect.poll(() => columnOrder(table)).toEqual([
		"",
		"Title",
		"Status",
		"Company",
		"Program",
		"Applicants",
		"Posted",
	]);
});
