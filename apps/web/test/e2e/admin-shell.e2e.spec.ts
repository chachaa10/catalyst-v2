import {
  E2E_PROGRAM_CODE,
  E2E_PROGRAM_NAME,
  E2E_SECTION_CODE,
  E2E_TERM_CODE,
  E2E_TERM_NAME,
  signInAsAdmin,
} from "./admin.fixture";
import { expect, test } from "./rate-limit.fixture";

test("admin reaches terms and sections through the shell navigation", async ({
  page,
}) => {
  await signInAsAdmin(page);

  expect(new URL(page.url()).pathname).toBe("/admin");
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true })
  ).toBeVisible();
  await expect(page.getByText(E2E_TERM_NAME).first()).toBeVisible();

  const termsLink = page.getByRole("link", { name: "Terms", exact: true });

  await termsLink.click();
  await page.waitForURL("**/admin/terms");
  await page.waitForLoadState("networkidle");

  expect(new URL(page.url()).pathname).toBe("/admin/terms");
  await expect(termsLink).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { name: "Terms", exact: true })
  ).toBeVisible();
  await expect(page.getByText(E2E_TERM_NAME).first()).toBeVisible();
  await expect(page.getByText(E2E_TERM_CODE, { exact: true })).toBeVisible();

  const sectionsLink = page.getByRole("link", {
    name: "Sections",
    exact: true,
  });

  await sectionsLink.click();
  await page.waitForURL("**/admin/sections");
  await page.waitForLoadState("networkidle");

  expect(new URL(page.url()).pathname).toBe("/admin/sections");
  await expect(sectionsLink).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { name: "Sections", exact: true })
  ).toBeVisible();
  await expect(page.getByText(E2E_SECTION_CODE, { exact: true })).toBeVisible();
  await expect(
    page.getByText(`${E2E_PROGRAM_NAME} · ${E2E_PROGRAM_CODE}`).first()
  ).toBeVisible();
});
