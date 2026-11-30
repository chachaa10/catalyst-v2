/**
 * The companies family: companies, memberships, and verification cases.
 * Suspending a company needs a reason and reports errors in place.
 */
import { expect, test } from "@playwright/test";

import { fixtures } from "./fixtures";
import { expectHeading, expectShell } from "./journeys";

test.describe("companies screens", () => {
  test("the company screen asks for a reason before it suspends", async ({
    page,
  }) => {
    await page.goto("/admin/companies");
    await expectShell(page);
    await expectHeading(page, "Companies");
    await expect(page.getByText(fixtures().company.name).first()).toBeVisible();

    await page.goto(`/admin/companies/${fixtures().company.id}`);
    await expectHeading(page, fixtures().company.name);
    const reason = page.getByRole("textbox", { name: "Reason" });
    await expect(reason).toBeVisible();
    await expect(reason).not.toHaveAttribute("aria-invalid", "true");

    await page.getByRole("button", { name: "Suspend company" }).click();
    await expect(reason).toHaveAttribute("aria-invalid", "true");
    await expect(
      page.getByText("Enter a reason for the decision.")
    ).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
  });

  test("the membership screen reads access and offers no decision", async ({
    page,
  }) => {
    await page.goto("/admin/memberships");
    await expectShell(page);
    await expectHeading(page, "Memberships");
    await expect(page.getByText("Roberto Cruz").first()).toBeVisible();

    // The Company Auditor decides a person's access, so the Admin holds no
    // decision control here.
    await expect(page.getByRole("button", { name: "Revoke" })).toHaveCount(0);
    await expect(
      page.getByText("Company Auditors decide these requests.", {
        exact: false,
      })
    ).toBeVisible();
  });

  test("the verification case waits for an auditor before it assigns", async ({
    page,
  }) => {
    await page.goto("/admin/verification");
    await expectShell(page);
    await expectHeading(page, "Verification cases");

    await page.goto(`/admin/verification/${fixtures().verificationCase.id}`);
    await expectHeading(page, fixtures().company.name);

    const assign = page.getByRole("button", { name: "Assign auditor" });
    await expect(assign).toBeDisabled();

    await page
      .getByLabel("Auditor account")
      .selectOption({ label: "Carmen Aquino" });
    await expect(assign).toBeEnabled();
  });
});
