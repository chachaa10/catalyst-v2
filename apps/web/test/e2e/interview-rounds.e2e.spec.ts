import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";

import {
  APPLICATION_E2E_POSTING_SLUG,
  seedApplicationE2eFixture,
} from "./application-submission.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { createSignedSessionCookie } from "./session.fixture";

const applicationSlug = "e2e-interview-application";

test("representative and student schedule, reschedule, confirm and record attendance", async ({
  page,
}) => {
  test.setTimeout(180_000);

  const url = guardE2eDatabase(e2eDatabaseUrl());
  await seedApplicationE2eFixture(url);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const posting = await db.posting.findUniqueOrThrow({
      where: { slug: APPLICATION_E2E_POSTING_SLUG },
    });

    const student = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-role-student" },
    });

    const representative = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-application-representative" },
    });

    const enrollment = await db.enrollment.findFirstOrThrow({
      orderBy: { enrolledAt: "desc" },
      where: { studentId: student.id },
    });

    const branch = await db.postingBranch.findFirstOrThrow({
      where: { postingId: posting.id },
    });

    const policies = await db.policyDocument.findMany({
      where: {
        slug: {
          in: ["e2e-terms-and-conditions-v1", "e2e-data-privacy-notice-v1"],
        },
      },
    });

    const termsPolicy = policies.find(
      (policy) => policy.slug === "e2e-terms-and-conditions-v1"
    );

    const privacyPolicy = policies.find(
      (policy) => policy.slug === "e2e-data-privacy-notice-v1"
    );

    if (termsPolicy === undefined || privacyPolicy === undefined) {
      throw new Error("Missing seeded policy documents");
    }

    await Promise.all(
      [representative, student].map(
        async (user) =>
          await db.policyAcceptance.upsert({
            create: {
              privacyPolicyId: privacyPolicy.id,
              termsPolicyId: termsPolicy.id,
              userId: user.id,
            },
            update: {},
            where: {
              userId_termsPolicyId_privacyPolicyId: {
                privacyPolicyId: privacyPolicy.id,
                termsPolicyId: termsPolicy.id,
                userId: user.id,
              },
            },
          })
      )
    );

    const now = new Date();

    await db.application.create({
      data: {
        acknowledgedAt: now,
        acknowledgmentText: "I agree to share my application.",
        acknowledgmentVersion: "1",
        appliedAt: now,
        branchId: branch.id,
        coverNote: "Browser interview candidate message.",
        enrollmentId: enrollment.id,
        postingId: posting.id,
        slug: applicationSlug,
        status: "submitted",
        studentId: student.id,
      },
    });

    const representativeCookie = await createSignedSessionCookie(
      db,
      representative.id
    );

    const studentCookie = await createSignedSessionCookie(db, student.id);

    await page
      .context()
      .addCookies([{ ...representativeCookie, url: baseURL }]);
    await page.goto(`/company-representative/applications/${applicationSlug}`);
    await page.waitForLoadState("networkidle");

    await page.getByLabel("Interview time").fill("2027-12-01T09:00");
    await page.getByLabel("Round title (optional)").fill("Panel round");
    await page.getByRole("button", { name: "Schedule interview" }).click();
    await expect(
      page.getByText(/Interview scheduled for/u).first()
    ).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText("Panel round").first()).toBeVisible();

    await page.context().clearCookies();
    await page.context().addCookies([{ ...studentCookie, url: baseURL }]);
    await page.goto(`/student/applications/${applicationSlug}`);
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("Panel round").first()).toBeVisible();
    await page.getByRole("button", { name: "Confirm attendance" }).click();
    await expect(page.getByText(/Attendance confirmed/u).first()).toBeVisible({
      timeout: 10_000,
    });

    await page.getByRole("button", { name: "Request another time" }).click();
    await page
      .getByLabel("Reason for reschedule")
      .fill("There is a class conflict at that time.");
    await page
      .getByLabel("Suggested alternative time (optional)")
      .fill("2027-12-02T10:00");
    await page.getByRole("button", { name: "Send reschedule request" }).click();
    await expect(
      page.getByText("Reschedule request waiting for the employer")
    ).toBeVisible({ timeout: 10_000 });

    await page.context().clearCookies();
    await page
      .context()
      .addCookies([{ ...representativeCookie, url: baseURL }]);
    await page.goto(`/company-representative/applications/${applicationSlug}`);
    await page.waitForLoadState("networkidle");

    await expect(
      page
        .getByRole("article")
        .getByText("Reschedule requested", { exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Approve reschedule" }).click();
    await expect(page.getByText(/Reschedule approved/u).first()).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "Record attendance" }).click();
    await expect(
      page.getByText(/attendance recorded as completed/iu)
    ).toBeVisible({
      timeout: 10_000,
    });

    const round = await db.interviewRound.findFirstOrThrow({
      where: { application: { slug: applicationSlug } },
    });

    expect(round.attendanceOutcome).toBe("completed");
    expect(round.rsvpAt).toBeNull();
    expect(round.scheduleVersion).toBe(2);
  } finally {
    await db.$disconnect();
  }
});
