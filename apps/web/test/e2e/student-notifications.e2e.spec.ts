import type { Page } from "@playwright/test";

import { gotoSettled, signInWithMfa } from "./admin.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expect, test } from "./rate-limit.fixture";
import {
  STUDENT_NOTICE_EMAIL,
  STUDENT_NOTICE_PASSWORD,
  STUDENT_NOTICE_TITLE,
  seedStudentNotificationsFixture,
} from "./student-notifications.fixture";

test.beforeAll(async () => {
  await seedStudentNotificationsFixture(guardE2eDatabase(e2eDatabaseUrl()));
});

const signInAsStudent = async (page: Page) => {
  await signInWithMfa(page, {
    email: STUDENT_NOTICE_EMAIL,
    home: "/student",
    password: STUDENT_NOTICE_PASSWORD,
    role: "student",
  });
};

test("student notification filters load and marking a notice read updates the row", async ({
  page,
}) => {
  await signInAsStudent(page);

  await gotoSettled(
    page,
    "/student/notifications?view=unread&category=applications&q=E2E"
  );
  await page.waitForLoadState("networkidle");

  await expect(
    page.getByRole("heading", { name: "Notifications", exact: true })
  ).toBeVisible();

  const filteredRow = page
    .locator("li")
    .filter({ hasText: STUDENT_NOTICE_TITLE })
    .first();

  await expect(filteredRow).toBeVisible();
  await filteredRow.getByRole("button", { name: "Mark read" }).click();

  await expect(
    page.getByText("Notification marked as read", { exact: true }).first()
  ).toBeVisible();

  await gotoSettled(page, "/student/notifications");
  await page.waitForLoadState("networkidle");

  const row = page
    .locator("li")
    .filter({ hasText: STUDENT_NOTICE_TITLE })
    .first();

  await expect(row).toBeVisible();
  await expect(row.getByText("Read", { exact: true })).toBeVisible();
});
