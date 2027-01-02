import { createPrismaClient } from "@catalyst-v2/db";

import { or } from "../orm-client";
import { seedApplicationE2eFixture } from "./application-submission.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expect, test } from "./rate-limit.fixture";
import { createSignedSessionCookie } from "./session.fixture";

for (const source of ["external", "internal"]) {
  test(`representative approves an offer extension and the student confirms the ${source} placement`, async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const url = guardE2eDatabase(e2eDatabaseUrl());
    const seeded = await seedApplicationE2eFixture(url);
    const db = createPrismaClient({ DATABASE_URL: url });
    const applicationSlug = `e2e-offer-application-${seeded.runKey}`;
    const proofSlug = `e2e-review-proof-${seeded.runKey}`;
    const externalRequestSlug = `e2e-external-review-${seeded.runKey}`;

    try {
      const posting = await db.orm.public.Posting.where({
        slug: seeded.postingSlug,
      }).firstOrThrow();

      const student = await db.orm.public.User.where({
        slug: seeded.student.slug,
      }).firstOrThrow();

      const { representative } = seeded;

      const enrollment = await db.orm.public.Enrollment.where({
        studentId: student.id,
      })
        .orderBy((x) => x.enrolledAt.desc())
        .firstOrThrow();

      const branch = await db.orm.public.PostingBranch.where({
        postingId: posting.id,
      }).firstOrThrow();

      const policies = await db.orm.public.PolicyDocument.where((x) =>
        x.slug.in(["e2e-terms-and-conditions-v1", "e2e-data-privacy-notice-v1"])
      ).all();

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
            await db.orm.public.PolicyAcceptance.upsert({
              create: {
                privacyPolicyId: privacyPolicy.id,
                termsPolicyId: termsPolicy.id,
                userId: user.id,
              },
              update: {},
              conflictOn: ["userId", "termsPolicyId", "privacyPolicyId"],
            })
        )
      );

      const now = new Date();

      await db.orm.public.Application.create({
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

      const offer = await db.orm.public.Offer.where((x) =>
        x.application.some((r) => r.slug.eq(applicationSlug))
      ).firstOrThrow();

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

      const assignment = await db.orm.public.AdviserAssignment.where({
        sectionId: enrollment.sectionId,
        termId: enrollment.termId,
        status: "active",
      }).firstOrThrow();

      const proof = await db.orm.public.File.create({
        slug: proofSlug,
        storageKey: "e2e/review-proof.pdf",
        mimeType: "application/pdf",
        originalFilename: "proof.pdf",
        uploadedById: student.id,
        scanStatus: "clean",
        sizeBytes: 300n,
      });

      const request = await db.orm.public.ExternalPlacementRequest.create({
        studentId: student.id,
        enrollmentId: enrollment.id,
        slug: externalRequestSlug,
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
        const dialog = page.getByRole("alertdialog");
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

      const placement = await db.orm.public.Placement.where({
        studentId: student.id,
      }).firstOrThrow();

      expect(placement).toMatchObject({
        source,
        status: "pending_requirements",
        enrollmentId: enrollment.id,
        deployedAt: null,
      });
    } finally {
      await db.orm.public.Placement.where((x) =>
        or(
          x.externalRequest.some((r) => r.slug.eq(externalRequestSlug)),
          x.application.some((r) => r.slug.eq(applicationSlug))
        )
      ).deleteAll();
      await db.orm.public.ExternalPlacementRequest.where({
        slug: externalRequestSlug,
      }).deleteAll();
      await db.orm.public.File.where({ slug: proofSlug }).deleteAll();
      await db.orm.public.Offer.where((x) =>
        x.application.some((r) => r.slug.eq(applicationSlug))
      ).deleteAll();
      await db.close();
    }
  });
}
