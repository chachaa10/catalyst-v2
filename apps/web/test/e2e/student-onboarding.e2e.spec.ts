import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";

import { seedAuthRolesFixture } from "./auth-roles.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

test("student deep links require missing identity details after policy acceptance", async ({
  page,
}) => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  const { users } = await seedAuthRolesFixture(url);
  const student = users.find((user) => user.role === "student");

  if (student === undefined) {
    throw new Error("Missing student fixture");
  }

  const db = createPrismaClient({ DATABASE_URL: url });

  await db.user.update({
    where: { id: student.id },
    data: { birthday: null, gender: null, phoneNumber: null },
  });
  await db.studentProfile.upsert({
    where: { userId: student.id },
    create: { studentId: "20261223", userId: student.id },
    update: {},
  });
  await db.$disconnect();
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/student\/onboarding/u);

  const response = await page.request.get("/student/profile", {
    maxRedirects: 0,
  });

  expect(response.status()).toBe(303);
  expect(response.headers()["location"]).toBe("/student/onboarding");
  await page.goto("/student/onboarding?step=personal");
  await page.getByLabel("Birthday", { exact: true }).fill("2003-04-05");
  await page.getByLabel("Gender", { exact: true }).fill("Female");
  await page.getByLabel("Phone number", { exact: true }).fill("09171234567");
  await page
    .locator('form[action*="savePersonal"] button[type="submit"]')
    .click();
  await expect(page).toHaveURL(/step=preferences/u);
  await page.goto("/student/onboarding?step=personal");
  await expect(page.locator('input[name="birthday"]')).toHaveCount(0);
  await expect(page.locator('input[name="gender"]')).toHaveCount(0);
});
