import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";

import {
  APPLICATION_E2E_POSTING_SLUG,
  seedApplicationE2eFixture,
} from "./application-submission.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { createSignedSessionCookie } from "./session.fixture";

const reviewApplicationSlug = "e2e-review-application";
const secondApplicationSlug = "e2e-review-second-application";

test("representative reviews, bulk-decides and revokes stale file access", async ({
  page,
}) => {
  test.setTimeout(180_000);

  const url = guardE2eDatabase(e2eDatabaseUrl());
  const seeded = await seedApplicationE2eFixture(url);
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

    const resume = await db.file.findUniqueOrThrow({
      where: { slug: "e2e-application-resume" },
    });

    const endorsement = await db.file.findUniqueOrThrow({
      where: { slug: "e2e-application-endorsement" },
    });

    const portfolio = await db.file.findUniqueOrThrow({
      where: { slug: "e2e-application-portfolio" },
    });

    const secondStudent = await db.user.upsert({
      create: {
        email: "second.candidate@catalyst.seed",
        emailVerified: true,
        givenName: "Second",
        institutionId: seeded.company.institutionId,
        name: "Second Candidate",
        role: "student",
        slug: "e2e-review-second-student",
        status: "active",
        surname: "Candidate",
      },
      update: {},
      where: { slug: "e2e-review-second-student" },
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

    await db.policyAcceptance.upsert({
      create: {
        privacyPolicyId: privacyPolicy.id,
        termsPolicyId: termsPolicy.id,
        userId: representative.id,
      },
      update: {},
      where: {
        userId_termsPolicyId_privacyPolicyId: {
          privacyPolicyId: privacyPolicy.id,
          termsPolicyId: termsPolicy.id,
          userId: representative.id,
        },
      },
    });

    await db.application.deleteMany({
      where: {
        slug: { in: [reviewApplicationSlug, secondApplicationSlug] },
      },
    });

    const now = new Date();

    await db.application.create({
      data: {
        acknowledgedAt: now,
        acknowledgmentText: "I agree to share my application.",
        acknowledgmentVersion: "1",
        appliedAt: now,
        branchId: branch.id,
        coverNote: "Browser review candidate message.",
        documentsSnapshot: {
          entries: [
            {
              documentId: resume.slug,
              fileName: resume.originalFilename,
              key: "resume",
              kind: "resume",
              label: "Resume",
              requirementKey: null,
              uploadedAt: now.toISOString(),
            },
            {
              documentId: endorsement.slug,
              fileName: endorsement.originalFilename,
              key: "endorsement",
              kind: "endorsement_letter",
              label: "Endorsement letter",
              requirementKey: null,
              uploadedAt: now.toISOString(),
            },
            {
              documentId: portfolio.slug,
              fileName: portfolio.originalFilename,
              key: "portfolio",
              kind: "additional_document",
              label: "Portfolio",
              requirementKey: "portfolio",
              uploadedAt: now.toISOString(),
            },
          ],
        },
        endorsementFileId: endorsement.id,
        enrollmentId: enrollment.id,
        postingId: posting.id,
        resumeFileId: resume.id,
        slug: reviewApplicationSlug,
        status: "submitted",
        studentId: student.id,
      },
    });

    await db.application.create({
      data: {
        branchId: branch.id,
        coverNote: "Second browser candidate.",
        postingId: posting.id,
        slug: secondApplicationSlug,
        status: "submitted",
        studentId: secondStudent.id,
      },
    });

    const cookie = await createSignedSessionCookie(db, representative.id);
    await page.context().addCookies([{ ...cookie, url: baseURL }]);

    await page.goto(
      `/company-representative/applications?postingId=${APPLICATION_E2E_POSTING_SLUG}`
    );
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByRole("heading", { name: "Applicant review" })
    ).toBeVisible();
    await expect(page.getByText("Mikaela Ramos").first()).toBeVisible();
    await expect(page.getByText("Second Candidate").first()).toBeVisible();

    await page
      .locator("li")
      .filter({ hasText: "Mikaela Ramos" })
      .getByRole("link", { name: /Open application/u })
      .click();
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("Read", { exact: true }).first()).toBeVisible();
    await expect(
      page.getByText("mikaela.ramos@catalyst.seed").first()
    ).toBeVisible();
    await expect(page.getByText(resume.originalFilename).first()).toBeVisible();

    await page.goto(
      `/company-representative/applications?postingId=${APPLICATION_E2E_POSTING_SLUG}`
    );
    await page.waitForLoadState("networkidle");

    await page.getByLabel("Select Mikaela Ramos").check();
    await page.getByLabel("Select Second Candidate").check();
    await page.getByRole("button", { name: /Bulk decision/u }).click();
    const bulkDialog = page.getByRole("dialog");
    await expect(
      bulkDialog.getByRole("heading", { name: "Confirm bulk decision" })
    ).toBeVisible();
    await bulkDialog
      .getByRole("button", { name: "Apply bulk decision" })
      .click();
    await expect(page.getByText(/2 updated, 0 skipped/u)).toBeVisible({
      timeout: 10_000,
    });
    await expect(
      page.getByText("Under review", { exact: true }).first()
    ).toBeVisible();

    await page
      .locator("li")
      .filter({ hasText: "Mikaela Ramos" })
      .getByRole("link", { name: /Open application/u })
      .click();
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: "Shortlist", exact: true }).click();
    await expect(page.getByText(/Mikaela Ramos is shortlisted/u)).toBeVisible({
      timeout: 10_000,
    });
    await page.reload({ waitUntil: "networkidle" });
    await expect(
      page.getByText("Shortlisted", { exact: true }).first()
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Reject application", exact: true })
      .first()
      .click();
    const rejectDialog = page.getByRole("dialog");
    await expect(
      rejectDialog.getByRole("heading", { name: "Reject this application?" })
    ).toBeVisible();
    await rejectDialog
      .getByLabel("Rejection reason")
      .fill("We selected another applicant for this role.");
    await rejectDialog
      .getByRole("button", { name: "Reject application", exact: true })
      .click();
    await expect(
      page.getByText(
        "Contact details, message, skills and submitted files were removed"
      )
    ).toBeVisible({ timeout: 10_000 });
    await expect(
      page.getByText("Rejection reason shown to the student")
    ).toBeVisible();
    await expect(
      page.getByText("Rejected", { exact: true }).first()
    ).toBeVisible();
    await expect(page.getByText(resume.originalFilename)).toHaveCount(0);

    const staleFile = await page.request.get(
      `${baseURL}/company-representative/applications/${reviewApplicationSlug}/documents/${resume.slug}`
    );

    expect(staleFile.status()).toBe(403);
  } finally {
    await db.$disconnect();
  }
});
