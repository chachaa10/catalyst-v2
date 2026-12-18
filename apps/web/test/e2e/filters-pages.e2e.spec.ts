import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

import {
  E2E_SECTION_CODE,
  E2E_TERM_CODE,
  E2E_TERM_NAME,
  gotoSettled,
  signInAsAdmin,
} from "./admin.fixture";

const expectIconOnly = async (trigger: Locator) => {
  await expect(trigger).toBeVisible();
  const triggerText = await trigger.textContent();
  expect(triggerText?.trim() ?? "").toBe("");
  await expect(trigger.locator("svg").first()).toBeVisible();
};

test("term state filter applies, narrows the list, and clears through the URL", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await gotoSettled(page, "/admin/terms");
  await page.waitForLoadState("networkidle");

  const termState = page.getByRole("combobox", { name: "Term state" });

  await expectIconOnly(termState);

  await termState.hover();
  await expect(page.getByRole("tooltip", { name: "Term state" })).toBeVisible();

  await termState.click();
  await page.getByRole("option", { name: "Active", exact: true }).click();
  await page.waitForURL((url) => url.searchParams.get("state") === "active");
  await page.waitForLoadState("networkidle");
  expect(new URL(page.url()).searchParams.get("state")).toBe("active");
  await expect(termState).toHaveAttribute("aria-label", "Term state: Active");
  await expectIconOnly(termState);
  await expect(
    page.getByText(E2E_TERM_NAME, { exact: true }).first()
  ).toBeVisible();

  await termState.click();
  await page.getByRole("option", { name: "Planned", exact: true }).click();
  await page.waitForURL((url) => url.searchParams.get("state") === "planned");
  await page.waitForLoadState("networkidle");
  expect(new URL(page.url()).searchParams.get("state")).toBe("planned");
  await expect(termState).toHaveAttribute("aria-label", "Term state: Planned");
  await expect(page.getByText("No terms match", { exact: true })).toBeVisible();
  await expect(page.getByText(E2E_TERM_NAME, { exact: true })).toHaveCount(0);

  await page.getByRole("link", { name: "Clear filters" }).click();
  await page.waitForURL((url) => url.searchParams.get("state") === null);
  await page.waitForLoadState("networkidle");

  expect(new URL(page.url()).searchParams.get("state")).toBeNull();
  await expect(termState).toHaveAttribute("aria-label", "Term state");
  await expect(
    page.getByText(E2E_TERM_NAME, { exact: true }).first()
  ).toBeVisible();
});

test("clearing a status filter resyncs the trigger and the next pick", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await gotoSettled(page, "/admin/terms");
  await page.waitForLoadState("networkidle");

  const status = page.getByRole("combobox", { name: "Status" });

  const archived = page.getByRole("option", {
    name: "Archived",
    exact: true,
  });

  await expectIconOnly(status);
  await status.click();
  await expect(archived).toBeVisible();
  await archived.click();
  await page.waitForURL((url) => url.searchParams.get("status") === "archived");
  await page.waitForLoadState("networkidle");
  expect(new URL(page.url()).searchParams.get("status")).toBe("archived");

  await expect(status).toHaveAttribute("aria-label", "Status: Archived");
  await expectIconOnly(status);

  await status.hover();
  await expect(
    page.getByRole("tooltip", { name: "Status: Archived" })
  ).toBeVisible();

  await status.click();
  await expect(archived).toBeVisible();
  await expect(archived).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(archived).toBeHidden();

  await page.getByRole("link", { name: "Clear filters" }).click();
  await page.waitForURL((url) => url.searchParams.get("status") === null);
  await page.waitForLoadState("networkidle");

  expect(new URL(page.url()).searchParams.get("status")).toBeNull();
  await expect(status).toHaveAttribute("aria-label", "Status");
  await expectIconOnly(status);

  await status.click();
  await expect(
    page.getByRole("option", { name: "Not archived", exact: true })
  ).toBeVisible();
  await expect(archived).not.toHaveAttribute("aria-selected", "true");

  await archived.click();
  await page.waitForURL((url) => url.searchParams.get("status") === "archived");
  await page.waitForLoadState("networkidle");
  expect(new URL(page.url()).searchParams.get("status")).toBe("archived");
  await expect(status).toHaveAttribute("aria-label", "Status: Archived");
});

test("sections term filter applies and clears through the URL", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await gotoSettled(page, "/admin/sections");
  await page.waitForLoadState("networkidle");

  const term = page.getByRole("combobox", { name: "Term" });

  await expectIconOnly(term);

  await term.click();
  await page.getByRole("option", { name: E2E_TERM_NAME }).click();
  await page.waitForURL(
    (url) => url.searchParams.get("term") === E2E_TERM_CODE
  );
  await page.waitForLoadState("networkidle");
  expect(new URL(page.url()).searchParams.get("term")).toBe(E2E_TERM_CODE);
  await expect(term).toHaveAttribute("aria-label", /^Term: /u);
  await expectIconOnly(term);
  await expect(
    page.getByRole("link", { name: E2E_SECTION_CODE, exact: true })
  ).toBeVisible();

  await page.getByRole("link", { name: "Clear filters" }).click();
  await page.waitForURL((url) => url.searchParams.get("term") === null);
  await page.waitForLoadState("networkidle");

  expect(new URL(page.url()).searchParams.get("term")).toBeNull();
  await expect(term).toHaveAttribute("aria-label", "Term");
  await expect(
    page.getByRole("link", { name: E2E_SECTION_CODE, exact: true })
  ).toBeVisible();
});

test("placements ending filter applies and clears through the URL", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await gotoSettled(page, "/admin/placements");
  await page.waitForLoadState("networkidle");

  const endingTrigger = page.getByRole("button", {
    name: /Ending within/u,
  });

  await expectIconOnly(endingTrigger);

  await endingTrigger.click();
  const endingInput = page.getByPlaceholder("Any time");

  await expect(endingInput).toBeVisible();
  await endingInput.fill("7");
  await endingInput.press("Enter");
  await page.waitForURL((url) => url.searchParams.get("ending") === "7");
  await page.waitForLoadState("networkidle");
  expect(page.url()).toContain("ending=7");
  await page.keyboard.press("Escape");
  await expect(endingTrigger).toHaveAttribute(
    "aria-label",
    "Ending within (days): 7"
  );
  await expectIconOnly(endingTrigger);

  await endingTrigger.click();
  const clearedInput = page.getByPlaceholder("Any time");

  await expect(clearedInput).toBeVisible();
  await clearedInput.fill("");
  await clearedInput.press("Enter");
  await expect
    .poll(() => new URL(page.url()).searchParams.get("ending") !== "7")
    .toBe(true);
  await page.waitForLoadState("networkidle");

  const clearedEnding = new URL(page.url()).searchParams.get("ending");

  expect(clearedEnding === null || clearedEnding === "").toBe(true);
  await page.keyboard.press("Escape");
  await expect(endingTrigger).toHaveAttribute(
    "aria-label",
    "Ending within (days)"
  );
  await expectIconOnly(endingTrigger);
});

test("companies search shows the empty result for an unknown company", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await gotoSettled(page, "/admin/companies");
  await page.waitForLoadState("networkidle");

  await expect(page.getByRole("heading", { name: "Companies" })).toBeVisible();

  const search = page.getByLabel("Search companies (optional)", {
    exact: true,
  });

  await expect(search).toBeVisible();
  await search.fill("e2e-no-such-company-probe");
  await search.press("Enter");
  await page.waitForURL(
    (url) => url.searchParams.get("search") === "e2e-no-such-company-probe"
  );
  await page.waitForLoadState("networkidle");
  expect(new URL(page.url()).searchParams.get("search")).toBe(
    "e2e-no-such-company-probe"
  );
  await expect(
    page.getByText("No companies match", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("Try a different search or status.", { exact: true })
  ).toBeVisible();
});

test("settings profile saves a new display name and restores it", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await gotoSettled(page, "/admin/settings/profile");
  await page.waitForLoadState("networkidle");

  const displayName = page.getByLabel("Display name");
  const originalName = await displayName.inputValue();

  await expect(displayName).toBeVisible();
  await displayName.fill("E2E Admin Probe");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(displayName).toHaveValue("E2E Admin Probe");
  await expect(
    page.getByText(/Display name updated to E2E Admin Probe/u)
  ).toBeVisible();
  await page.waitForLoadState("networkidle");

  await displayName.fill(originalName);
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(displayName).toHaveValue(originalName);
  await expect(
    page.getByText(`Display name updated to ${originalName}.`, { exact: false })
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Save name" })).toBeEnabled();
  await page.waitForLoadState("networkidle");
});
