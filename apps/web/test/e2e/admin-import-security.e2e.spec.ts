import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  E2E_ADMIN_EMAIL,
  E2E_ADMIN_PASSWORD,
  E2E_PROGRAM_CODE,
  E2E_SECTION_CODE,
  gotoSettled,
  signInAsAdmin,
  signInWith,
} from "./admin.fixture";

const IMPORT_STUDENT_ID = "99331002";
const IMPORT_STUDENT_EMAIL = "import.probe.e2e@example.com";
const IMPORT_INVALID_ID = "E2EIMP01";
const IMPORT_INVALID_EMAIL = "import.invalid.e2e@example.com";
const IMPORT_INVALID_ERROR = "Enter 8 digits for the student ID.";
const NEW_ADMIN_PASSWORD = "E2eAdminProbe1234!";

const STUDENT_SEARCH_LABEL =
  "Search by name, student ID, email, program, or section (optional)";

const importCsvText = [
  "studentId,firstName,middleName,surname,extensionName,yearLevel,program,sectionCourse,email",
  `${IMPORT_STUDENT_ID},ImportProbe,,E2EImport,,3,${E2E_PROGRAM_CODE},${E2E_SECTION_CODE} OJT,${IMPORT_STUDENT_EMAIL}`,
  `${IMPORT_INVALID_ID},ImportInvalid,,E2EImportInvalid,,3,${E2E_PROGRAM_CODE},${E2E_SECTION_CODE} OJT,${IMPORT_INVALID_EMAIL}`,
  "",
].join("\n");

const importCsvFile = {
  buffer: Buffer.from(importCsvText, "utf-8"),
  mimeType: "text/csv",
  name: "e2e-students-import.csv",
};

const attachImportFile = async (page: Page) => {
  await page.locator('input#file[type="file"]').setInputFiles(importCsvFile);
};

const openSecurityPage = async (page: Page) => {
  await gotoSettled(page, "/admin/settings/security");
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("heading", { name: "Security", exact: true })
  ).toBeVisible();
};

const signOutFromLayout = async (page: Page) => {
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.waitForURL("**/login");
  await page.waitForLoadState("networkidle");
  expect(new URL(page.url()).pathname).toBe("/login");
  await expect(
    page.getByRole("heading", { name: "Sign in", exact: true })
  ).toBeVisible();
};

const submitPasswordChange = async (
  page: Page,
  currentPassword: string,
  newPassword: string
) => {
  await openSecurityPage(page);

  await page
    .getByLabel("Current password", { exact: true })
    .fill(currentPassword);
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page
    .getByLabel("Confirm new password", { exact: true })
    .fill(newPassword);
  await page
    .getByRole("button", { name: "Change password", exact: true })
    .click();

  await expect(
    page.getByLabel("Current password", { exact: true })
  ).toHaveValue("");
  await expect(page.getByLabel("New password", { exact: true })).toHaveValue(
    ""
  );
  await expect(
    page.getByLabel("Confirm new password", { exact: true })
  ).toHaveValue("");
  await page.waitForLoadState("networkidle");
};

const expectPasswordVisibilityToggle = async (
  page: Page,
  inputLabel: string,
  showName: string,
  hideName: string
) => {
  const input = page.getByLabel(inputLabel, { exact: true });

  await expect(input).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: showName, exact: true }).click();
  await expect(input).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: hideName, exact: true }).click();
  await expect(input).toHaveAttribute("type", "password");
};

const sidebarLinks = [
  { heading: "Overview", href: "/admin", label: "Home" },
  { heading: "Terms", href: "/admin/terms", label: "Terms" },
  { heading: "Sections", href: "/admin/sections", label: "Sections" },
  {
    heading: "Section courses",
    href: "/admin/section-courses",
    label: "Section courses",
  },
  { heading: "Courses", href: "/admin/courses", label: "Courses" },
  { heading: "Students", href: "/admin/students", label: "Students" },
  {
    heading: "Staff accounts",
    href: "/admin/staff",
    label: "Staff accounts",
  },
  {
    heading: "Permission matrix",
    href: "/admin/permissions",
    label: "Permission matrix",
  },
  { heading: "Companies", href: "/admin/companies", label: "Companies" },
  {
    heading: "Memberships",
    href: "/admin/memberships",
    label: "Memberships",
  },
  {
    heading: "Verification cases",
    href: "/admin/verification",
    label: "Verification cases",
  },
  {
    heading: "Placements",
    href: "/admin/placements",
    label: "Placements",
  },
  { heading: "Audit trail", href: "/admin/audit", label: "Audit trail" },
  { heading: "Reports", href: "/admin/reports", label: "Reports" },
  {
    heading: "Data requests",
    href: "/admin/data-requests",
    label: "Data requests",
  },
] as const;

test.describe("admin import, security, and shell", () => {
  test.describe.configure({ mode: "serial" });

  test("admin previews and saves a student CSV import, then finds the student", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/students/import");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: "Import students", exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(
        "The header must be: studentId, firstName, middleName, surname, extensionName, yearLevel, program, sectionCourse, email.",
        { exact: true }
      )
    ).toBeVisible();

    await attachImportFile(page);
    await page
      .getByRole("button", { name: "Preview import", exact: true })
      .click();

    await expect(
      page.getByRole("heading", { name: "Import preview", exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(
        "2 rows read. 1 ready. 1 failed. 0 duplicate student IDs.",
        { exact: true }
      )
    ).toBeVisible();
    await expect(
      page.getByText(
        /Created 1 · Updated 0 · Failed 1 · Valid 1|Created 0 · Updated 1 · Failed 1 · Valid 1/u
      )
    ).toBeVisible();
    await expect(
      page.getByText(`Line 3 · ${IMPORT_INVALID_ID}: ${IMPORT_INVALID_ERROR}`, {
        exact: true,
      })
    ).toBeVisible();

    const validRow = page
      .getByRole("row")
      .filter({ hasText: IMPORT_STUDENT_ID });

    await expect(validRow).toBeVisible();
    await expect(validRow).toContainText("2");
    await expect(validRow).toContainText(IMPORT_STUDENT_ID);
    await expect(validRow).toContainText(/Created|Updated/u);
    await expect(validRow).toContainText("No errors");

    const invalidRow = page
      .getByRole("row")
      .filter({ hasText: IMPORT_INVALID_ID });

    await expect(invalidRow).toBeVisible();
    await expect(invalidRow).toContainText("3");
    await expect(invalidRow).toContainText(IMPORT_INVALID_ID);
    await expect(invalidRow).toContainText("Failed");
    await expect(invalidRow).toContainText(IMPORT_INVALID_ERROR);

    await attachImportFile(page);
    await page
      .getByRole("button", { name: "Save import", exact: true })
      .click();

    await expect(
      page.getByRole("heading", { name: "Import saved", exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(
        "2 rows read. 1 ready. 1 failed. 0 duplicate student IDs.",
        { exact: true }
      )
    ).toBeVisible();
    await expect(
      page.getByText(
        /Created 1 · Updated 0 · Failed 1 · Valid 1|Created 0 · Updated 1 · Failed 1 · Valid 1/u
      )
    ).toBeVisible();
    await expect(
      page.getByText(`Line 3 · ${IMPORT_INVALID_ID}: ${IMPORT_INVALID_ERROR}`, {
        exact: true,
      })
    ).toBeVisible();
    await expect(validRow).toContainText(/Created|Updated/u);
    await expect(validRow).toContainText("No errors");
    await expect(invalidRow).toContainText(IMPORT_INVALID_ERROR);

    await gotoSettled(page, "/admin/students");
    await page.waitForLoadState("networkidle");

    const search = page.getByLabel(STUDENT_SEARCH_LABEL, { exact: true });
    await search.fill(IMPORT_STUDENT_ID);
    await search.press("Enter");
    await page.waitForLoadState("networkidle");

    const studentRow = page.getByRole("row", {
      name: /ImportProbe E2EImport/u,
    });

    await expect(studentRow).toBeVisible();
    await expect(studentRow).toContainText(IMPORT_STUDENT_ID);
    await expect(studentRow).toContainText("ImportProbe E2EImport");
    await expect(studentRow).toContainText(IMPORT_STUDENT_EMAIL);
    await expect(page.getByRole("row", { name: /ImportInvalid/u })).toHaveCount(
      0
    );
  });

  test("security password toggles flip and validation rejects blank and mismatched passwords", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await openSecurityPage(page);

    await expect(
      page
        .getByRole("region", { name: "Signed-in account", exact: true })
        .getByText(E2E_ADMIN_EMAIL, { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Change password", exact: true })
    ).toBeVisible();

    const currentPassword = page.getByLabel("Current password", {
      exact: true,
    });

    await currentPassword.fill("ToggleProbe123!");
    await expectPasswordVisibilityToggle(
      page,
      "Current password",
      "Show current password",
      "Hide current password"
    );
    await expect(currentPassword).toHaveValue("ToggleProbe123!");

    await expectPasswordVisibilityToggle(
      page,
      "New password",
      "Show new password",
      "Hide new password"
    );
    await expectPasswordVisibilityToggle(
      page,
      "Confirm new password",
      "Show confirm password",
      "Hide confirm password"
    );

    await currentPassword.fill("");
    await page.getByLabel("New password", { exact: true }).fill("");
    await page.getByLabel("Confirm new password", { exact: true }).fill("");
    await page
      .getByRole("button", { name: "Change password", exact: true })
      .click();

    const blankTopAlert = page.locator("p[role='alert']");
    await expect(blankTopAlert).toHaveText(
      "Enter your current password. Enter a new password."
    );
    await expect(
      page.locator("[data-slot='field-error']", {
        hasText: "Enter your current password.",
      })
    ).toBeVisible();
    await expect(
      page.locator("[data-slot='field-error']", {
        hasText: "Enter a new password.",
      })
    ).toBeVisible();
    await expect(page.locator("[data-slot='field-error']")).toHaveCount(2);
    expect(new URL(page.url()).pathname).toBe("/admin/settings/security");

    await currentPassword.fill(E2E_ADMIN_PASSWORD);
    await page
      .getByLabel("New password", { exact: true })
      .fill("MismatchProbe123!");
    await page
      .getByLabel("Confirm new password", { exact: true })
      .fill("MismatchProbe456!");
    await page
      .getByRole("button", { name: "Change password", exact: true })
      .click();

    const mismatchTopAlert = page.locator("p[role='alert']");
    await expect(mismatchTopAlert).toHaveText(
      "The new passwords do not match."
    );
    await expect(
      page.locator("[data-slot='field-error']", {
        hasText: "The new passwords do not match.",
      })
    ).toBeVisible();
    await expect(page.locator("[data-slot='field-error']")).toHaveCount(1);
    await expect(page.getByLabel("New password", { exact: true })).toHaveValue(
      "MismatchProbe123!"
    );
    expect(new URL(page.url()).pathname).toBe("/admin/settings/security");
  });

  test("admin changes the shared password and restores the original", async ({
    page,
  }) => {
    await signInAsAdmin(page);

    let changedToProbe = false;
    let restored = false;

    try {
      await submitPasswordChange(page, E2E_ADMIN_PASSWORD, NEW_ADMIN_PASSWORD);
      changedToProbe = true;

      await expect(
        page.getByText(
          "Password changed. Sign in with the new password from now on. Other sessions were signed out.",
          { exact: true }
        )
      ).toBeVisible();

      await signOutFromLayout(page);
      await signInWith(page, {
        email: E2E_ADMIN_EMAIL,
        password: NEW_ADMIN_PASSWORD,
      });
      await expect(
        page.getByRole("heading", { name: "Overview", exact: true })
      ).toBeVisible();

      await submitPasswordChange(page, NEW_ADMIN_PASSWORD, E2E_ADMIN_PASSWORD);
      restored = true;

      await signOutFromLayout(page);
      await signInAsAdmin(page);
      await expect(
        page.getByRole("heading", { name: "Overview", exact: true })
      ).toBeVisible();
    } finally {
      if (changedToProbe && !restored) {
        await gotoSettled(page, "/admin/settings/security");
        await page.waitForLoadState("networkidle");

        if (new URL(page.url()).pathname !== "/admin/settings/security") {
          await signInWith(page, {
            email: E2E_ADMIN_EMAIL,
            password: NEW_ADMIN_PASSWORD,
          });
        }

        await submitPasswordChange(
          page,
          NEW_ADMIN_PASSWORD,
          E2E_ADMIN_PASSWORD
        );
        await signOutFromLayout(page);
        await signInAsAdmin(page);
      }
    }
  });

  for (const entry of sidebarLinks) {
    test(`admin reaches ${entry.label} through the layout navigation`, async ({
      page,
    }) => {
      await signInAsAdmin(page);

      const link = page.getByRole("link", {
        name: entry.label,
        exact: true,
      });

      await expect(link).toBeVisible();
      await link.click();
      await page.waitForURL(`**${entry.href}`);
      await page.waitForLoadState("networkidle");

      expect(new URL(page.url()).pathname).toBe(entry.href);
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(
        page.getByRole("heading", { name: entry.heading, exact: true })
      ).toBeVisible();
    });
  }

  test("admin theme toggle flips the dark class and flips it back", async ({
    page,
  }) => {
    await signInAsAdmin(page);

    const isDark = async () => {
      const dark = await page.evaluate(() =>
        document.documentElement.classList.contains("dark")
      );

      return dark;
    };

    const startsDark = await isDark();

    await page
      .getByRole("button", {
        name: startsDark ? "Switch to light theme" : "Switch to dark theme",
        exact: true,
      })
      .click();
    await expect.poll(isDark).toBe(!startsDark);

    await page
      .getByRole("button", {
        name: startsDark ? "Switch to dark theme" : "Switch to light theme",
        exact: true,
      })
      .click();
    await expect.poll(isDark).toBe(startsDark);
  });

  test("admin opens the mobile navigation at a small viewport and navigates through it", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 844, width: 390 });
    await signInAsAdmin(page);

    const openNavigation = page.getByRole("button", {
      name: "Open navigation",
      exact: true,
    });

    await expect(openNavigation).toBeVisible();
    await openNavigation.click();

    const dialog = page.getByRole("dialog", {
      name: "Admin navigation",
      exact: true,
    });

    await expect(dialog).toBeVisible();

    const termsLink = dialog.getByRole("link", {
      name: "Terms",
      exact: true,
    });

    await expect(termsLink).toBeVisible();
    await termsLink.click();
    await page.waitForURL("**/admin/terms");
    await page.waitForLoadState("networkidle");

    expect(new URL(page.url()).pathname).toBe("/admin/terms");
    await expect(
      page.getByRole("heading", { name: "Terms", exact: true })
    ).toBeVisible();
    await expect(dialog).toBeHidden();
  });

  test("layout sign out lands on the login page", async ({ page }) => {
    await signInAsAdmin(page);
    await expect(
      page.getByRole("heading", { name: "Overview", exact: true })
    ).toBeVisible();

    await signOutFromLayout(page);
  });
});
