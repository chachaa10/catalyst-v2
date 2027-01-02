import type { Page } from "@playwright/test";

import { seedUpcomingTerm, withE2eDatabase } from "./academic-term.fixture";
import {
  E2E_TERM_CODE,
  E2E_TERM_NAME,
  gotoSettled,
  signInAsAdmin,
} from "./admin.fixture";
import { expect, test } from "./rate-limit.fixture";

const chooseOption = async (
  page: Page,
  triggerName: string,
  optionName: string
) => {
  const trigger = page.getByRole("combobox", {
    name: triggerName,
    exact: true,
  });

  const option = page.getByRole("option", {
    name: optionName,
    exact: true,
  });

  await expect(async () => {
    if ((await option.count()) === 0) {
      await trigger.click();
    }

    await expect(option).toHaveCount(1, { timeout: 1000 });
  }).toPass({ timeout: 30_000 });
  await option.click();
};

test.describe("terms", () => {
  for (const title of ["Enrollments", "Adviser assignments"]) {
    test(`downloads filtered operational lists for ${title} and denies direct access`, async ({
      page,
      request,
    }) => {
      const path = `/admin/terms/${E2E_TERM_CODE}`;
      await signInAsAdmin(page);

      await gotoSettled(page, path);
      await page.getByRole("link", { name: title, exact: true }).click();
      await page
        .getByLabel("Search (optional)", { exact: true })
        .fill("missing student");
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await page.waitForURL(
        (url) => url.searchParams.get("search") === "missing student"
      );
      await expect(page.getByText("No matching records.")).toBeVisible();

      const checkDownload = async (format: string) => {
        const link = page.getByRole("link", { name: `Download ${format}` });
        await expect(link).toHaveAttribute("href", /search=missing\+student/u);

        const [download] = await Promise.all([
          page.waitForEvent("download"),
          link.click(),
        ]);

        expect(download.suggestedFilename()).toMatch(
          new RegExp(`\\.${format.toLowerCase()}$`, "u")
        );
      };

      await checkDownload("CSV");
      await checkDownload("XLSX");
      const endpoint = `${new URL(page.url()).pathname}/export?format=csv`;
      const invalid = await page.request.get(`${endpoint}&columns=hours`);
      expect(invalid.status()).toBe(400);
      const denied = await request.get(endpoint, { maxRedirects: 0 });
      expect(denied.ok()).toBeFalsy();
    });
  }

  test("creates a term with a generated name and code", async ({
    page,
  }, testInfo) => {
    const year = 2031 + testInfo.retry;
    const createdTermName = `${year}-${year + 1} A.Y. First Semester`;
    const createdTermCode = `${year}-${year + 1}-1st`;

    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/terms");
    await page.waitForLoadState("networkidle");

    await page.getByRole("link", { name: "New term", exact: true }).click();
    await page.waitForURL("**/admin/terms/new");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByText("Generated term name", { exact: true })
    ).toBeVisible();
    await expect(page.getByLabel("Name", { exact: true })).toHaveCount(0);
    await expect(page.getByLabel("Code", { exact: true })).toHaveCount(0);

    await page.getByLabel("Start date", { exact: true }).fill(`${year}-08-17`);
    await page.getByLabel("End date", { exact: true }).fill(`${year}-12-18`);
    await chooseOption(page, "Semester", "First Semester");

    await expect(
      page.getByText(createdTermName, { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(createdTermCode, { exact: true })
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Create term", exact: true })
      .click();
    await page.waitForURL("**/admin/terms");
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByText(createdTermName, { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(createdTermCode, { exact: true })
    ).toBeVisible();
    await expect(page.getByText("Term created", { exact: true })).toBeVisible();
    await expect(page.getByText(/Semester: First$/u)).toBeVisible();

    const termSearch = page.getByLabel("Search terms (optional)", {
      exact: true,
    });

    await termSearch.fill(createdTermCode);
    await termSearch.press("Enter");
    await page.waitForURL(
      (url) => url.searchParams.get("search") === createdTermCode
    );
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByText(createdTermName, { exact: true })
    ).toBeVisible();
    await expect(page.getByText(E2E_TERM_NAME, { exact: true })).toHaveCount(0);
    await expect(page.getByText(E2E_TERM_CODE, { exact: true })).toHaveCount(0);
  });

  test("regenerates the term name when the semester changes", async ({
    page,
  }, testInfo) => {
    const year = 2076 + testInfo.retry;
    const CREATED_TERM_NAME = `${year}-${year + 1} A.Y. First Semester`;
    const CREATED_TERM_CODE = `${year}-${year + 1}-1st`;
    const SECOND_TERM_NAME = `${year}-${year + 1} A.Y. Second Semester`;
    const SECOND_TERM_CODE = `${year}-${year + 1}-2nd`;

    const term = await withE2eDatabase(
      async (db) =>
        await seedUpcomingTerm(db, {
          code: CREATED_TERM_CODE,
          name: CREATED_TERM_NAME,
          year,
        })
    );

    await signInAsAdmin(page);
    await gotoSettled(page, `/admin/terms/${term.slug}`);
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: CREATED_TERM_NAME, exact: true })
    ).toBeVisible();

    await chooseOption(page, "Semester", "Second Semester");

    await expect(
      page.getByText(SECOND_TERM_NAME, { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(`· ${SECOND_TERM_CODE}`, { exact: true })
    ).toBeVisible();

    await page.getByRole("button", { name: "Save term", exact: true }).click();
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: SECOND_TERM_NAME, exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(`Name: ${CREATED_TERM_NAME} → ${SECOND_TERM_NAME}`, {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByText(`Code: ${CREATED_TERM_CODE} → ${SECOND_TERM_CODE}`)
    ).toBeVisible();

    await chooseOption(page, "Semester", "First Semester");

    await expect(
      page.getByText(CREATED_TERM_NAME, { exact: true }).first()
    ).toBeVisible();

    await page.getByRole("button", { name: "Save term", exact: true }).click();
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: CREATED_TERM_NAME, exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(`Name: ${SECOND_TERM_NAME} → ${CREATED_TERM_NAME}`, {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByText(`Code: ${SECOND_TERM_CODE} → ${CREATED_TERM_CODE}`)
    ).toBeVisible();
  });

  test("shows the planned initial state and rejects an active create POST", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/terms/new");

    await expect(
      page.getByRole("combobox", { name: "State", exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByText("Configure cohort hours before activating this term.")
    ).toBeVisible();

    const response = await page.request.post("/admin/terms/new", {
      form: {
        endsAt: "2052-12-18",
        semester: "first",
        startsAt: "2052-08-17",
        state: "active",
      },
      headers: { origin: new URL(page.url()).origin },
      maxRedirects: 0,
    });

    expect(response.status()).toBe(400);
    expect(await response.text()).toContain("Choose a state: Planned.");
  });

  test("previews term setup without writing, then copies only settings and sections", async ({
    page,
  }, testInfo) => {
    const { source: sourceTerm, target: targetTerm } = await withE2eDatabase(
      async (db) => {
        const source = await seedUpcomingTerm(db, {
          code: `copy-source-${testInfo.retry}`,
          name: "Copy source fixture",
          year: 2071 + testInfo.retry * 2,
        });

        const target = await seedUpcomingTerm(db, {
          code: `copy-target-${testInfo.retry}`,
          name: "Copy target fixture",
          year: 2072 + testInfo.retry * 2,
        });

        const program = await db.orm.public.Program.where({
          slug: "bsce",
        }).firstOrThrow();

        const adviser = await db.orm.public.User.where({
          slug: "e2e-adviser",
        }).firstOrThrow();

        const admin = await db.orm.public.User.where({
          slug: "e2e-admin",
        }).firstOrThrow();

        await db.orm.public.ProgramCohortSettings.create({
          createdById: admin.id,
          creditCeilingHours: 500,
          pefThresholdHours: 400,
          programId: program.id,
          requiredHours: 486,
          slug: `${source.slug}-settings`,
          termId: source.id,
        });
        await db.orm.public.Section.create({
          generatedName: "BSCE3Y",
          programId: program.id,
          sectionIdentifier: "Y",
          slug: `${source.slug}-section`,
          termId: source.id,
          yearLevel: 3,
        });
        await db.orm.public.AdviserAssignment.create({
          adviserId: adviser.id,
          assignedById: admin.id,
          programId: program.id,
          slug: `${source.slug}-assignment`,
          termId: source.id,
        });

        return { source, target };
      }
    );

    const targetSetup = async () =>
      await withE2eDatabase(async (db) => {
        const term = await db.orm.public.AcademicTerm.where({
          id: targetTerm.id,
        })
          .include("adviserAssignments", (r) => r.count())
          .include("cohortSettings", (r) => r.count())
          .include("sections", (r) => r.count())
          .firstOrThrow();

        return {
          adviserAssignments: term.adviserAssignments,
          cohortSettings: term.cohortSettings,
          sections: term.sections,
        };
      });

    await signInAsAdmin(page);
    await gotoSettled(page, `/admin/terms/${sourceTerm.slug}/setup`);
    await chooseOption(
      page,
      "Target upcoming term",
      `${targetTerm.name} (${targetTerm.code})`
    );
    await page
      .getByRole("button", { name: "Preview copy", exact: true })
      .click();
    await expect(
      page.getByText(`Copy preview into ${targetTerm.code}`, { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Section structures: 1", { exact: true })
    ).toBeVisible();
    await expect(page.getByText(/assignments: 1/u)).toBeVisible();
    expect(await targetSetup()).toStrictEqual({
      adviserAssignments: 0,
      cohortSettings: 0,
      sections: 0,
    });

    await page.getByRole("button", { name: "Copy setup", exact: true }).click();
    await page.waitForURL(`**/admin/terms/${targetTerm.slug}`);
    await expect(
      page.getByText("Term setup copied", { exact: true })
    ).toBeVisible();
    expect(await targetSetup()).toStrictEqual({
      adviserAssignments: 0,
      cohortSettings: 1,
      sections: 1,
    });
  });

  test("shows complete friendly guidance on an empty submit", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/terms/new");
    await page.waitForLoadState("networkidle");

    await page
      .getByRole("button", { name: "Create term", exact: true })
      .click();

    await expect(
      page.getByText("Enter a start date. Enter an end date.", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByText("Enter a start date.", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Enter an end date.", { exact: true })
    ).toBeVisible();

    const bodyText = await page.locator("body").textContent();
    expect(bodyText).not.toContain("length of at least 1");
    expect(bodyText).not.toContain('["endsAt"]');
    expect(bodyText).not.toContain("Expected a value");
  });

  test("shows a friendly semester message for an invalid semester", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/terms/new");
    await page.waitForLoadState("networkidle");

    await page.getByLabel("Start date", { exact: true }).fill("2031-08-17");
    await page.getByLabel("End date", { exact: true }).fill("2031-12-18");

    await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>(
        'input[name="semester"]'
      );

      if (input) {
        input.value = "Blanditiis molestiae";
      }
    });

    await expect(page.getByText(/undefined/u)).toHaveCount(0);

    await page
      .getByRole("button", { name: "Create term", exact: true })
      .click();

    await expect(
      page.getByText(
        "Choose a semester: First Semester, Second Semester, or Mid Year.",
        { exact: true }
      )
    ).toHaveCount(2);

    const bodyText = await page.locator("body").textContent();
    expect(bodyText).not.toContain("Blanditiis molestiae");
    expect(bodyText).not.toContain("undefined");
  });

  test("blocks creating a term shorter than three months until the end date is fixed", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await gotoSettled(page, "/admin/terms/new");
    await page.waitForLoadState("networkidle");

    await page.getByLabel("Start date", { exact: true }).fill("2041-08-17");
    await page.getByLabel("End date", { exact: true }).fill("2041-10-17");

    await expect(
      page.getByText(
        "End date must be at least 3 months after the start date.",
        {
          exact: true,
        }
      )
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Create term", exact: true })
    ).toBeDisabled();

    await page.getByLabel("End date", { exact: true }).fill("2041-11-17");

    await expect(
      page.getByText(
        "End date must be at least 3 months after the start date.",
        {
          exact: true,
        }
      )
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Create term", exact: true })
    ).toBeEnabled();
  });
});
