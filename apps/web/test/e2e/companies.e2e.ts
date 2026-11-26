/**
 * The companies family: companies, memberships, and verification cases.
 * A decision needs a reason, so the confirm control stays disabled until the
 * reason carries text and the dialog announces why.
 */
import { expect, test } from "@playwright/test";

import { fixtures } from "./fixtures";
import { expectHeading, expectReasonDialog, expectShell } from "./journeys";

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
    await expect(page.getByRole("status")).toHaveText("");

    await page.getByRole("button", { name: "Suspend" }).click();
    await expectReasonDialog(page, "Suspend this company?", "Suspend");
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
      page.getByText("The Company Auditor decides", { exact: false })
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
