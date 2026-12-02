/**
 * The setup family: terms, sections, and section courses.
 * The screens hold no confirm dialog, so the journey proves the hidden state
 * control and the disabled adviser control instead.
 */
import { expect, test } from "@playwright/test";

import { adminCredentials } from "./env";
import { fixtures } from "./fixtures";
import { expectHeading, expectShell } from "./journeys";

test.describe("setup screens", () => {
  test("the term list shows its count and the term screen hides Set active", async ({
    page,
  }) => {
    await page.goto("/admin/terms");
    await expectShell(page);
    await expectHeading(page, "Terms");
    await expect(page.getByText(/^1 term$/u).first()).toBeVisible();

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

    // The bulk bar appears with the first selected row.
    await page
      .getByRole("checkbox", { name: /^Select row /u })
      .first()
      .click();
    const assign = page.getByRole("button", { name: "Assign adviser" });
    await expect(assign).toBeVisible();
    await expect(assign).toBeDisabled();

    await page.goto(`/admin/section-courses/${fixtures().sectionCourse.id}`);
    await expectHeading(page, "On-the-Job Training");
    await expect(
      page.getByText("Roster", { exact: true }).first()
    ).toBeVisible();
    const select = page.getByLabel("New adviser");
    const currentAdviser = await select.inputValue();
    const values = await select
      .locator("option")
      .evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value)
      );
    const other = values.find(
      (value) => value !== "" && value !== currentAdviser
    );
    const reassign = page.getByRole("button", { name: "Reassign adviser" });
    await expect(reassign).toBeDisabled();
    await select.selectOption(other ?? "");
    await expect(reassign).toBeEnabled();
  });

  test("the term form only enables saving when the term has changes", async ({
    page,
  }) => {
    await page.goto(`/admin/terms/${fixtures().term.id}`);
    const name = page.getByLabel("Term name");
    const save = page.getByRole("button", { name: "Save changes" });
    const success = page.getByText("Term saved.", { exact: true });
    const originalName = fixtures().term.name;

    await expect(save).toBeDisabled();
    await name.fill(`${originalName} edited`);
    await expect(save).toBeEnabled();
    await name.fill(originalName);
    await expect(save).toBeDisabled();

    const saveName = async (updatedName: string) => {
      await name.fill(updatedName);
      await expect(save).toBeEnabled();
      await save.click();
      await expectHeading(page, updatedName);
      await expect(success).toBeVisible();
      await expect(save).toBeDisabled();
      await expect(page).not.toHaveURL(/notice=/u);
    };

    await saveName(`${originalName} edited`);
    await page.getByRole("button", { name: "Close toast" }).click();
    await expect(success).toBeHidden();
    await saveName(originalName);
  });
});

/**
 * A sign-out revokes the session token on the server. This test keeps its own
 * context, so the stored session that the other specs share stays valid.
 */
test.describe("the actor change", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("a private read is not restored after the actor changes", async ({
    baseURL,
    page,
  }) => {
    const admin = await page.request.post("/api/login", {
      data: {
        identifier: adminCredentials.email,
        password: adminCredentials.password,
      },
    });
    expect(admin.ok(), "sign in as the admin").toBe(true);

    await page.goto("/admin/holidays");
    await expect(
      page.getByRole("heading", { name: "Dates in the term" })
    ).toBeVisible();

    // Sign out while the calendar read may still be in flight.
    const signedOut = await page.request.post("/api/auth/sign-out", {
      headers: { origin: baseURL ?? "" },
    });
    expect(signedOut.ok(), "sign out clears the session").toBe(true);
    await page.goto("/login");
    await expect(page).toHaveURL(/\/login$/u);

    const student = await page.request.post("/api/login", {
      data: {
        identifier: fixtures().students.ana.email,
        password: adminCredentials.password,
      },
    });
    expect(student.ok(), "sign in as another actor").toBe(true);
    await page.goto("/admin/holidays");
    await expect(
      page.getByRole("heading", { name: "Dates in the term" })
    ).toHaveCount(0);

    // Sign in as the first actor again. The page loads fresh, private data.
    const ended = await page.request.post("/api/auth/sign-out", {
      headers: { origin: baseURL ?? "" },
    });
    expect(ended.ok(), "sign out of the second actor").toBe(true);
    await page.goto("/login");
    await expect(page).toHaveURL(/\/login$/u);
    const again = await page.request.post("/api/login", {
      data: {
        identifier: adminCredentials.email,
        password: adminCredentials.password,
      },
    });
    expect(again.ok(), "sign in as the admin again").toBe(true);
    await page.goto("/admin/holidays");
    await expect(
      page.getByRole("heading", { name: "Dates in the term" })
    ).toBeVisible();
  });
});
