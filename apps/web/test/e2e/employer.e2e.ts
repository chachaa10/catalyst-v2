import { execFileSync } from "node:child_process";

import { expect, test } from "@playwright/test";

import { fixtures } from "./e2e.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expectHeading } from "./journeys";
import { actAs, employerEmail } from "./session";

const query = (sql: string) => {
  const output = execFileSync(
    "psql",
    [guardE2eDatabase(e2eDatabaseUrl()), "-A", "-t", "-c", sql],
    { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] }
  );

  return output.trim();
};

type JsonValue =
  | JsonRecord
  | readonly JsonValue[]
  | boolean
  | number
  | string
  | null;

interface JsonRecord {
  readonly [key: string]: JsonValue;
}

const isJsonRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null;

const scopeOf = (email: string) => {
  const [assignment = "", company = ""] = query(
    `SELECT ra.id, ra."scopeId"
FROM user_role_assignment ra
JOIN "user" u ON u.id = ra."userId"
WHERE u.email = '${email}' AND ra.role = 'EMPLOYER' AND ra."revokedAt" IS NULL
ORDER BY ra."grantedAt" DESC
LIMIT 1`
  ).split("|");

  return { assignment, company };
};

test.beforeEach(async ({ page }) => {
  await actAs(page, employerEmail);
});

test.describe("the employer workspace", () => {
  test("the dashboard shows the company state", async ({ page }) => {
    await page.goto("/employer");
    await expectHeading(page, "Employer workspace");
  });

  test("the company screen shows the two checks and the access card", async ({
    page,
  }) => {
    await page.goto("/employer/company");
    await expectHeading(page, "Company record");

    await expect(page.getByText(/Company:/u).first()).toBeVisible();
    await expect(page.getByText(/Your access:/u).first()).toBeVisible();
    await expect(page.getByText(/Your company access/u).first()).toBeVisible();
  });

  test("the postings screen lists the published posting and creates one", async ({
    page,
  }) => {
    await page.goto("/employer/postings");
    await expectHeading(page, "Postings");

    await expect(page.getByText("IT Support Intern").first()).toBeVisible();

    await page.getByLabel("Program").selectOption({ index: 1 });
    await page.getByLabel("Title").fill("Data encoder intern");
    await page
      .getByLabel("Description")
      .fill("Encode the supplier records and check the weekly totals.");
    await page.getByLabel("Place").fill("Quezon City");
    await page.getByLabel("Slots").fill("2");
    await page.getByLabel("Starts").fill("2026-12-01");
    await page.getByLabel("Ends").fill("2027-03-01");
    await page.getByLabel("Application deadline").fill("2026-11-30");
    await page.getByRole("button", { name: "Create the draft" }).click();

    await expectHeading(page, "Data encoder intern");
  });

  test("the application queue opens Marco and saves a state", async ({
    page,
  }) => {
    await page.goto("/employer/applications");
    await expectHeading(page, "Application queue");

    await expect(page.getByText("Marco Diaz").first()).toBeVisible();

    await page.getByRole("link", { name: "Open", exact: true }).first().click();
    await expectHeading(page, "Marco Diaz");

    await page.locator("#review-status").selectOption("shortlisted");
    await page.getByRole("button", { name: "Save the state" }).click();

    await expect(page.getByText(/shortlisted/iu).first()).toBeVisible();
  });

  test("the hosted students list holds the seeded placements", async ({
    page,
  }) => {
    await page.goto("/employer/placements");
    await expectHeading(page, "Hosted students");

    await expect(
      page.getByText(/Maria Clara|Rico Bautista/u).first()
    ).toBeVisible();
  });

  test("the company screen carries the seeded company name", async ({
    page,
  }) => {
    await page.goto("/employer/company");
    await expectHeading(page, "Company record");
    await expect(page.getByText(fixtures().company.name).first()).toBeVisible();
  });

  test("a data read belongs to one company and one assignment", async ({
    page,
  }) => {
    const scope = scopeOf(employerEmail);
    expect(scope.assignment).not.toBe("");
    expect(scope.company).toBe(fixtures().company.id);
    await actAs(page, employerEmail);

    const own = await page.request.get(
      `/employer/data/placements?company=${scope.company}&assignment=${scope.assignment}`
    );

    expect(own.status()).toBe(200);
    const body: unknown = await own.json();

    if (
      !isJsonRecord(body) ||
      !("placements" in body) ||
      !isJsonRecord(body["placements"]) ||
      !("value" in body["placements"]) ||
      !Array.isArray(body["placements"]["value"])
    ) {
      throw new Error("The placement response has no rows.");
    }

    const rows: unknown[] = body["placements"]["value"];
    expect(rows.length).toBeGreaterThan(0);

    for (const row of rows) {
      expect(row).toHaveProperty("companyName", fixtures().company.name);
    }

    const otherCompany = await page.request.get(
      `/employer/data/placements?company=another-company&assignment=${scope.assignment}`
    );

    expect(otherCompany.status()).toBe(403);

    const otherAssignment = await page.request.get(
      `/employer/data/placements?company=${scope.company}&assignment=another-assignment`
    );

    expect(otherAssignment.status()).toBe(403);
  });

  test("a native post still saves the application state", async ({ page }) => {
    await page.goto("/employer/applications");
    await page.getByRole("link", { name: "Open", exact: true }).first().click();
    await expectHeading(page, "Marco Diaz");
    await page.locator("#review-status").selectOption("interview");
    await page.getByRole("button", { name: "Save the state" }).click();
    await expect(
      page.getByText("The application state is saved. The student sees it.")
    ).toBeVisible();
  });

  test("company details keep the native post and exact unchanged feedback", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      baseURL,
      javaScriptEnabled: false,
    });

    const page = await context.newPage();

    try {
      await actAs(page, employerEmail);
      await page.goto("/employer/company");
      await expectHeading(page, "Company record", { hydrated: false });

      await page.getByRole("button", { name: "Save the details" }).click();
      await expectHeading(page, "Company record", { hydrated: false });
      await expect(
        page.getByText(
          "The company details are already saved. No changes made."
        )
      ).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test("the important groups sit on a card in both themes", async ({
    page,
  }) => {
    await actAs(page, employerEmail);
    await page.goto("/employer/company");
    await expectHeading(page, "Company record");

    const registration = page
      .getByRole("region", {
        name: "Check 1 · Company registration",
      })
      .locator('[data-slot="card"]');

    await page.emulateMedia({ colorScheme: "light" });
    await expect(registration).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)"
    );
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(registration).toHaveCSS("background-color", "rgb(21, 31, 46)");
  });
});
