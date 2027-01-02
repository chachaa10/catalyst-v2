import { fileURLToPath } from "node:url";

import type { Page } from "@playwright/test";

import { signInWithMfa } from "./admin.fixture";
import { AUTH_ROLE_USERS, seedAuthRolesFixture } from "./auth-roles.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expect, test } from "./rate-limit.fixture";

const declareAuthentic = async (page: Page) => {
  const declare = page.locator("#declare");

  await expect(async () => {
    if (!(await declare.isChecked())) {
      await declare.click();
    }

    await expect(declare).toBeChecked({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
};

test("representative submits and the assigned Auditor reviews both proofs", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);

  page.setDefaultTimeout(20_000);

  await seedAuthRolesFixture(guardE2eDatabase(e2eDatabaseUrl()));

  const rep = AUTH_ROLE_USERS.find(
    (user) => user.role === "company_representative"
  );

  const auditor = AUTH_ROLE_USERS.find((user) => user.role === "auditor");

  if (!rep || !auditor) {
    throw new Error("Missing role fixture");
  }

  await signInWithMfa(page, { ...rep, role: "company_representative" });
  await page
    .locator("#company-representative-content")
    .getByRole("link", { name: "Company registration" })
    .click();
  await page.locator("#search").fill("Cedar");
  await page.getByRole("button", { name: "Search companies" }).click();

  await page.locator("#companyName").fill("Cedar Works");
  await page.locator("#registrationNumber").fill("CW123");
  await page.locator("#industry").fill("Design");
  await page.locator("#organizationType").fill("Corporation");
  await page.locator("#city").fill("Manila");
  await page.locator("#province").fill("Metro Manila");
  await page.locator("#address").fill("11 Road");
  await page.locator("#contactPhone").fill("12345");
  await page.locator("#contactEmail").fill("cedar@example.org");
  await page.locator("#fullName").fill("Jo Yu");
  await page.locator("#jobTitle").fill("Director");
  await page.locator("#branches").fill("East\nWest");

  const proof = fileURLToPath(
    new URL("../registration-1.jpg", import.meta.url)
  );

  await page.locator("#business").setInputFiles(proof);
  await page.locator("#authority").setInputFiles(proof);
  await declareAuthentic(page);
  await page.getByRole("button", { name: "Submit registration" }).click();
  await expect(
    page.getByText("Submitted for combined review:", { exact: false })
  ).toBeVisible();
  const reviewer = await browser.newPage();
  reviewer.setDefaultTimeout(20_000);
  await signInWithMfa(reviewer, { ...auditor, role: "auditor" });
  await reviewer.getByRole("link", { name: "Verification queue" }).click();
  const row = reviewer.getByRole("article").filter({ hasText: "Cedar Works" });
  await row.getByRole("button", { name: "Claim request" }).click();
  await reviewer.getByRole("link", { name: "My reviews" }).click();
  await row.getByRole("link", { name: "Review registration" }).click();

  await expect(
    reviewer.getByLabel("Internal notes (optional)", { exact: true })
  ).toBeVisible();
  await reviewer
    .getByLabel("Internal note (not shown to applicant)")
    .fill("Keep for the review record");
  await reviewer.getByRole("button", { name: "Save internal note" }).click();
  await expect(
    reviewer
      .getByRole("status")
      .filter({ hasText: /Internal note saved on REG-/u })
  ).toBeVisible();
  await reviewer
    .getByLabel("Clarification to applicant")
    .fill("Confirm the branch addresses");
  await reviewer.getByRole("button", { name: "Send clarification" }).click();
  await expect(
    reviewer
      .getByRole("status")
      .filter({ hasText: /Clarification sent to the applicant for REG-/u })
  ).toBeVisible();

  const checkLayout = async (width: number) => {
    await reviewer.setViewportSize({ width, height: 844 });
    await reviewer.getByRole("button", { name: "Job title" }).click();
    await expect(
      reviewer.getByRole("img", { name: "Authority evidence" })
    ).toBeVisible();
    await reviewer.getByRole("button", { name: "Branch locations" }).click();
    await expect(
      reviewer.getByRole("img", { name: "Business evidence" })
    ).toBeVisible();
    await expect(reviewer.getByText("East West")).toBeVisible();
  };

  await checkLayout(390);
  await checkLayout(1280);

  const previewUrl = await reviewer
    .getByRole("img", { name: "Business evidence" })
    .getAttribute("src");

  const preview = new URL(previewUrl ?? "", reviewer.url());
  const response = await reviewer.request.get(preview.href);
  expect(response.status()).toBe(200);

  const original = await reviewer.request.get(
    `${preview.href}&download=original`
  );

  expect(original.status()).toBe(404);
  const denied = await page.request.get(preview.href, { maxRedirects: 0 });
  expect(denied.status()).not.toBe(200);

  const deniedDecision = async (action: string, bulk: boolean) => {
    const url = new URL(reviewer.url());
    const reference = url.searchParams.get("reference") ?? "";

    const body = new URLSearchParams({
      reference,
      revision: "1",
      decision: action,
      confirm: "on",
      category: "Other",
      summary: "Not eligible",
    });

    if (bulk) {
      body.append("reference", "second");
    }

    const result = await reviewer.request.post(url.href, {
      headers: {
        origin: url.origin,
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
        "x-sveltekit-action": "true",
      },
      data: body.toString(),
    });

    expect(await result.text()).toContain("Choose one request");
  };

  await deniedDecision("approve", true);
  await deniedDecision("reject", true);
  await deniedDecision("create", false);
  await deniedDecision("edit", false);
  await deniedDecision("delete", false);
  await reviewer.getByRole("button", { name: "Authority evidence" }).click();
  await reviewer.locator("#authority").fill("Sign the designation letter");
  await reviewer.getByRole("radio", { name: "Return whole package" }).click();
  await reviewer.locator("#confirm").click();
  await reviewer.getByRole("button", { name: "Record decision" }).click();
  await expect(reviewer).toHaveURL(/queue\?view=revision/u);
  await page.reload();
  await expect(
    page.getByText("Authority evidence: Sign the designation letter")
  ).toBeVisible();
  await page
    .locator("#authority")
    .setInputFiles(
      fileURLToPath(new URL("../registration-2.jpg", import.meta.url))
    );
  await declareAuthentic(page);
  await page.getByRole("button", { name: "Resubmit registration" }).click();
  await expect(page.getByText(/Resubmitted · REG-/u)).toBeVisible();
  await reviewer.getByRole("link", { name: "My reviews" }).click();
  await row.getByRole("link", { name: "Review registration" }).click();
  await reviewer
    .getByRole("radio", { name: "Approve company and authority" })
    .click();
  await reviewer.locator("#confirm").click();
  await reviewer.getByRole("button", { name: "Record decision" }).click();
  await expect(reviewer).toHaveURL(/queue\?view=completed/u);
  await page.reload();
  await expect(
    page.getByText("Company and authority approved.", { exact: false })
  ).toBeVisible();
  await reviewer.close();
});
