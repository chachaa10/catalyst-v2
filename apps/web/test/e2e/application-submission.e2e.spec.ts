import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { gotoSettled, signInWithMfa } from "./admin.fixture";
import {
  APPLICATION_E2E_ENDORSEMENT,
  APPLICATION_E2E_MESSAGE,
  APPLICATION_E2E_PORTFOLIO,
  APPLICATION_E2E_POSTING_SLUG,
  APPLICATION_E2E_RESUME,
  seedApplicationE2eFixture,
} from "./application-submission.fixture";
import { AUTH_ROLE_USERS } from "./auth-roles.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

const student = AUTH_ROLE_USERS.find((user) => user.role === "student");

if (student === undefined) {
  throw new Error("Missing student role fixture");
}

const signInStudent = async (page: Page) => {
  await signInWithMfa(page, {
    email: student.email,
    home: student.home,
    password: student.password,
    role: student.role,
  });
};

test.beforeAll(async () => {
  await seedApplicationE2eFixture(guardE2eDatabase(e2eDatabaseUrl()));
});

test("student autosaves, resumes, discards and submits a private branch application", async ({
  page,
}) => {
  await signInStudent(page);
  await gotoSettled(
    page,
    `/student/postings/${APPLICATION_E2E_POSTING_SLUG}/apply`
  );

  const message = page.getByLabel("Message to the employer (optional)");
  await message.fill(APPLICATION_E2E_MESSAGE);
  await expect(page.getByText("Draft saved", { exact: true })).toBeVisible({
    timeout: 10_000,
  });

  await page.reload({ waitUntil: "networkidle" });
  await expect(
    page.getByLabel("Message to the employer (optional)")
  ).toHaveValue(APPLICATION_E2E_MESSAGE);

  await page
    .getByRole("button", { name: "Discard draft", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Discard draft", exact: true })
    .click();
  await expect(
    page.getByText(
      "E2E Application Company — E2E Application Role. Saved draft removed.",
      {
        exact: false,
      }
    )
  ).toBeVisible();
  await expect(
    page.getByLabel("Message to the employer (optional)")
  ).toHaveValue("");

  await page
    .getByLabel("Message to the employer (optional)")
    .fill(APPLICATION_E2E_MESSAGE);
  await page.getByRole("button", { name: /Continue to documents/u }).click();

  await expect(page.getByText("Required application documents")).toBeVisible();
  await page
    .getByRole("radio", { name: new RegExp(APPLICATION_E2E_RESUME, "u") })
    .check();
  await page
    .getByRole("radio", { name: new RegExp(APPLICATION_E2E_ENDORSEMENT, "u") })
    .check();
  await page
    .getByRole("radio", { name: new RegExp(APPLICATION_E2E_PORTFOLIO, "u") })
    .check();
  await page.getByRole("button", { name: /Continue to review/u }).click();

  await expect(
    page.getByRole("heading", { name: "Recipient and selected workplace" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Required checklist and exact document versions",
    })
  ).toBeVisible();
  await expect(page.getByText(APPLICATION_E2E_PORTFOLIO).first()).toBeVisible();

  await page
    .getByLabel(/I agree that the company may read my resume/u)
    .check({ force: true });
  await page.getByLabel(/I agree to share my resume/u).check({ force: true });
  await page.getByRole("button", { name: /Submit application/u }).click();
  await page.waitForURL(/\/student\/applications\/[^/?]+$/u);

  await expect(
    page.getByRole("heading", { name: "E2E Application Role" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Submitted terms and selected branch" })
  ).toBeVisible();
  await expect(
    page.getByText(APPLICATION_E2E_MESSAGE, { exact: true }).first()
  ).toBeVisible();
  await expect(page.getByText(APPLICATION_E2E_PORTFOLIO).first()).toBeVisible();

  const db = createPrismaClient({
    DATABASE_URL: guardE2eDatabase(e2eDatabaseUrl()),
  });

  try {
    const applications = await db.orm.public.Application.where((x) =>
      x.posting.some((r) => r.slug.eq(APPLICATION_E2E_POSTING_SLUG))
    )
      .where((x) => x.student.some((r) => r.slug.eq("e2e-role-student")))
      .select("branchId", "status")
      .all();

    expect(applications).toHaveLength(1);
    expect(applications[0]?.status).toBe("submitted");
    expect(applications[0]?.branchId).not.toBeNull();
    expect(
      await db.orm.public.ApplicationDraft.where((x) =>
        x.posting.some((r) => r.slug.eq(APPLICATION_E2E_POSTING_SLUG))
      )
        .where((x) => x.student.some((r) => r.slug.eq("e2e-role-student")))
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total)
    ).toBe(0);
  } finally {
    await db.close();
  }
});
