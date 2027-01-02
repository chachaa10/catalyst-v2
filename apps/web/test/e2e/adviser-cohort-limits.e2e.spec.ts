import { signInAsAdviser } from "./admin.fixture";
import { expect, test } from "./rate-limit.fixture";

test("adviser sees assigned cohort limits and cannot change a started term", async ({
  page,
}) => {
  await signInAsAdviser(page);
  await page.goto("/adviser/cohorts");

  await expect(
    page.getByRole("heading", { name: "Cohort limits" })
  ).toBeVisible();
  await expect(
    page.getByText("No active program and term assignment yet.")
  ).toHaveCount(0);

  const form = page.locator("form[action='?/saveLimits']").first();
  await form.getByLabel("PEF eligibility hours").fill("430");
  await form.getByLabel("Credit ceiling hours (optional)").fill("500");
  await form.getByRole("button", { name: "Save limits" }).click();

  await expect(
    page
      .getByRole("alert")
      .getByText(/cannot be changed after the term starts/u)
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);
});
