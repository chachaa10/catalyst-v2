import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";

import {
  APPLICATION_E2E_POSTING_SLUG,
  seedApplicationE2eFixture,
} from "./application-submission.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { createSignedSessionCookie } from "./session.fixture";

const applicationSlug = "e2e-offer-application";

for (const source of ["external", "internal"]) {
  test(`representative approves an offer extension and the student confirms the ${source} placement`, async ({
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
          coverNote: "Browser offer candidate message.",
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
      await page.goto(
        `/company-representative/applications/${applicationSlug}`
      );
      await page.waitForLoadState("networkidle");

      await page
        .getByLabel("Employer message (optional)")
        .fill("Welcome to our team.");
      await page.getByRole("button", { name: "Send offer" }).click();
      await expect(
        page.getByText("Offer version 1", { exact: true })
      ).toBeVisible();

      const offer = await db.offer.findFirstOrThrow({
        where: { application: { slug: applicationSlug } },
      });

      await page.context().clearCookies();
      await page.context().addCookies([{ ...studentCookie, url: baseURL }]);
      await page.goto(`/student/offers/${offer.slug}`);
      await page.waitForLoadState("networkidle");
      await expect(
        page.getByRole("heading", { name: "Issued offer letter" })
      ).toBeVisible();
      await expect(
        page.getByText("Welcome to our team.", { exact: true })
      ).toBeVisible();

      const requested = new Date(Date.now() + 14 * 86_400_000)
        .toISOString()
        .slice(0, 16);

      await page.getByLabel("Requested deadline").fill(requested);
      await page.getByRole("button", { name: "Request extension" }).click();
      await expect(page.getByText(/Requested until .*pending/u)).toBeVisible();

      await page.context().clearCookies();
      await page
        .context()
        .addCookies([{ ...representativeCookie, url: baseURL }]);
      await page.goto(
        `/company-representative/applications/${applicationSlug}`
      );
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "Approve extension" }).click();
      await expect(
        page.getByText(/Approved extension request/u).first()
      ).toBeVisible();

      const assignment = await db.adviserAssignment.findFirstOrThrow({
        where: {
          sectionId: enrollment.sectionId,
          termId: enrollment.termId,
          status: "active",
        },
      });

      const proof = await db.file.create({
        data: {
          slug: "e2e-review-proof",
          storageKey: "e2e/review-proof.pdf",
          mimeType: "application/pdf",
          originalFilename: "proof.pdf",
          uploadedById: student.id,
          scanStatus: "clean",
          sizeBytes: 300n,
        },
      });

      const request = await db.externalPlacementRequest.create({
        data: {
          studentId: student.id,
          enrollmentId: enrollment.id,
          slug: "e2e-external-review",
          companyId: posting.companyId,
          companyReviewStatus: "not_required",
          submittedAt: new Date(),
          status: "submitted",
          positionTitle: "External designer",
          workLocation: "Manila",
          schedule: "Weekdays",
          supervisorName: "Alex Supervisor",
          supervisorContact: "supervisor@example.org",
          proofOfAcceptanceFileId: proof.id,
        },
      });

      const adviserCookie = await createSignedSessionCookie(
        db,
        assignment.adviserId
      );

      await page.context().clearCookies();
      await page.context().addCookies([{ ...adviserCookie, url: baseURL }]);
      await page.goto("/adviser");
      await page.waitForLoadState("networkidle");
      await expect(page.getByText(/Alex Supervisor/u)).toBeVisible();
      await page
        .getByRole("button", { name: "Approve evidence and supervision" })
        .click();
      await expect(page.getByText(/External designer approved/u)).toBeVisible();
      await page.context().clearCookies();
      await page.context().addCookies([{ ...studentCookie, url: baseURL }]);

      if (source === "internal") {
        await page.goto(`/student/offers/${offer.slug}`);
        await page.waitForLoadState("networkidle");
        await page
          .getByRole("button", { name: "Accept offer", exact: true })
          .click();
        const dialog = page.getByRole("dialog");
        await expect(dialog.getByText(/External designer/u)).toBeVisible();
        await dialog
          .getByText(/I understand that accepting this offer/u)
          .click();
        await dialog
          .getByRole("button", { name: "Accept offer", exact: true })
          .click();
        await expect(page).toHaveURL(
          new RegExp(`/student/applications/${applicationSlug}$`, "u")
        );
      } else {
        await page.goto(`/student/external/${request.slug}`);
        await page.waitForLoadState("networkidle");
        await expect(
          page.getByText(/Pending offer on application/u)
        ).toBeVisible();
        await page.getByText(/I acknowledge the approved terms/u).click();
        await page
          .getByRole("button", { name: "Acknowledge and confirm placement" })
          .click();
        await page
          .getByRole("button", { name: "Confirm placement", exact: true })
          .click();
        await expect(
          page.getByText("Placement confirmed", { exact: true }).first()
        ).toBeVisible();
      }

      const placement = await db.placement.findFirstOrThrow({
        where: { studentId: student.id },
      });

      expect(placement).toMatchObject({
        source,
        status: "pending_requirements",
        enrollmentId: enrollment.id,
        deployedAt: null,
      });
    } finally {
      await db.placement.deleteMany({
        where: {
          OR: [
            { externalRequest: { slug: "e2e-external-review" } },
            { application: { slug: applicationSlug } },
          ],
        },
      });
      await db.externalPlacementRequest.deleteMany({
        where: { slug: "e2e-external-review" },
      });
      await db.file.deleteMany({ where: { slug: "e2e-review-proof" } });
      await db.offer.deleteMany({
        where: { application: { slug: applicationSlug } },
      });
      await db.$disconnect();
    }
  });
}
