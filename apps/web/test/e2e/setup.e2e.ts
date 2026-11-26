/**
 * The setup family: terms, sections, and section courses.
 * The screens hold no confirm dialog, so the journey proves the hidden state
 * control and the disabled adviser control instead.
 */
import { expect, test } from "@playwright/test";

import { fixtures } from "./fixtures";
import { expectAnnouncement, expectHeading, expectShell } from "./journeys";

test.describe("setup screens", () => {
  test("the term list announces its count and the term screen hides Set active", async ({
    page,
  }) => {
    await page.goto("/admin/terms");
    await expectShell(page);
    await expectHeading(page, "Terms");
    await expectAnnouncement(page, "1 terms match.");

    await page.goto(`/admin/terms/${fixtures().term.id}`);
    await expectShell(page);
    await expectHeading(page, fixtures().term.name);

    // The term is active, so the screen offers the close action and no activate.
    await expect(page.getByRole("button", { name: "Set active" })).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Close term" })
    ).toBeVisible();
  });

  test("the section course screen holds the disabled adviser assignment", async ({
    page,
  }) => {
    await page.goto("/admin/section-courses");
    await expectShell(page);
    await expectHeading(page, "Section courses");

    const assign = page.getByRole("button", { name: "Assign adviser" });
    await expect(assign).toBeVisible();
    await expect(assign).toBeDisabled();

    await page.goto(`/admin/section-courses/${fixtures().sectionCourse.id}`);
    await expectHeading(page, "On-the-Job Training");
    await expect(
      page.getByRole("heading", { level: 2, name: "Roster" })
    ).toBeVisible();
    const reassign = page.getByRole("button", { name: "Reassign adviser" });
    await expect(reassign).toBeEnabled();
  });
});
