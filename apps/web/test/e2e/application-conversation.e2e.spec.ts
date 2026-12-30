import { fileURLToPath } from "node:url";

import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  APPLICATION_E2E_POSTING_SLUG,
  seedApplicationE2eFixture,
} from "./application-submission.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { createSignedSessionCookie } from "./session.fixture";

const applicationSlug = "e2e-conversation-application";

const attachmentPath = fileURLToPath(
  new URL("../registration-1.jpg", import.meta.url)
);

const useSession = async (
  page: Page,
  db: ReturnType<typeof createPrismaClient>,
  userId: bigint
) => {
  await page.context().clearCookies();
  const cookie = await createSignedSessionCookie(db, userId);
  await page.context().addCookies([{ ...cookie, url: baseURL }]);
};

test("student and representative discuss an application and access ends after closure", async ({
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

    const outsider = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-role-employer" },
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

    const existing = await db.application.findUnique({
      select: { id: true },
      where: { slug: applicationSlug },
    });

    if (existing !== null) {
      await db.communicationThread.deleteMany({
        where: {
          subjectId: existing.id,
          subjectType: "internship_application",
        },
      });
      await db.application.delete({ where: { id: existing.id } });
    }

    const now = new Date();

    const application = await db.application.create({
      data: {
        acknowledgedAt: now,
        acknowledgmentText: "I agree to share my application.",
        acknowledgmentVersion: "1",
        appliedAt: now,
        branchId: branch.id,
        coverNote: "Browser conversation candidate.",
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
        slug: applicationSlug,
        status: "submitted",
        studentId: student.id,
      },
    });

    await useSession(page, db, student.id);
    await page.goto(`/student/applications/${applicationSlug}`, {
      waitUntil: "networkidle",
    });
    await page.getByRole("link", { name: "Open conversation" }).click();
    await page.waitForURL(/\/student\/inbox\/[^/?]+/u);
    await page.waitForLoadState("networkidle");

    const threadPath = new URL(page.url()).pathname;
    const threadSlug = threadPath.split("/").at(-1) ?? "";

    expect(threadSlug.length).toBeGreaterThan(0);

    await page
      .getByRole("textbox", { name: "Message" })
      .fill("STUDENT-CONVERSATION-BODY");
    await page.locator('input[type="file"]').setInputFiles(attachmentPath);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Message sent", { exact: true })).toBeVisible({
      timeout: 10_000,
    });
    await expect(
      page.getByText("STUDENT-CONVERSATION-BODY", { exact: true }).last()
    ).toBeVisible();

    const attachmentLink = page
      .getByRole("link", { name: /Download registration-1\.jpg/u })
      .first();

    await expect(attachmentLink).toBeVisible();
    const attachmentHref = await attachmentLink.getAttribute("href");

    expect(attachmentHref).not.toBeNull();

    await useSession(page, db, representative.id);
    await page.goto(`/company-representative/applications/${applicationSlug}`, {
      waitUntil: "networkidle",
    });
    await page.getByRole("link", { name: "Open conversation" }).click();
    await page.waitForURL(/\/company-representative\/inbox\/[^/?]+/u);
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByText("STUDENT-CONVERSATION-BODY", { exact: true }).last()
    ).toBeVisible();

    const representativeAttachmentHref = await page
      .getByRole("link", { name: /Download registration-1\.jpg/u })
      .first()
      .getAttribute("href");

    expect(representativeAttachmentHref).toBe(
      `/company-representative/inbox/${encodeURIComponent(threadSlug)}/files/${(attachmentHref ?? "").split("/").at(-1)}`
    );

    const attachmentResponse = await page.request.get(
      `${baseURL}${attachmentHref ?? ""}`
    );

    expect([403, 404]).toContain(attachmentResponse.status());

    const representativeAttachmentResponse = await page.request.get(
      `${baseURL}${representativeAttachmentHref ?? ""}`
    );

    expect([200, 303].includes(representativeAttachmentResponse.status())).toBe(
      true
    );

    await page
      .getByRole("textbox", { name: "Message" })
      .fill("REPRESENTATIVE-CONVERSATION-REPLY");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Message sent", { exact: true })).toBeVisible({
      timeout: 10_000,
    });

    await useSession(page, db, outsider.id);

    const wrongThread = await page.request.get(
      `${baseURL}/company-representative/inbox/${threadSlug}`
    );

    expect(wrongThread.status()).toBe(404);

    await useSession(page, db, student.id);
    await page.goto("/student/notifications", { waitUntil: "networkidle" });
    await expect(
      page.getByText("New message in Catalyst").first()
    ).toBeVisible();
    await expect(
      page.getByText("REPRESENTATIVE-CONVERSATION-REPLY")
    ).toHaveCount(0);

    await useSession(page, db, representative.id);
    await page.goto(`/company-representative/applications/${applicationSlug}`, {
      waitUntil: "networkidle",
    });
    await page
      .getByRole("button", { name: "Reject application", exact: true })
      .first()
      .click();
    const rejectDialog = page.getByRole("dialog");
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
      page.getByRole("link", { name: "Open conversation" })
    ).toHaveCount(0);

    const closedThread = await page.request.get(
      `${baseURL}/company-representative/inbox/${threadSlug}`
    );

    const closedReply = await page.request.post(
      `${baseURL}/company-representative/inbox/${threadSlug}?/send`,
      {
        form: {
          body: "Reply after rejection",
          nonce: "e2e-closed-reply-nonce",
        },
      }
    );

    const closedAttachment = await page.request.get(
      `${baseURL}${representativeAttachmentHref ?? ""}`
    );

    expect(closedThread.status()).toBe(404);
    expect([400, 403, 404]).toContain(closedReply.status());
    expect(closedAttachment.status()).toBe(404);

    await useSession(page, db, student.id);
    await page.goto(`/student/applications/${applicationSlug}`, {
      waitUntil: "networkidle",
    });
    await page.getByRole("link", { name: "Open conversation" }).click();
    await page.waitForURL(/\/student\/inbox\/[^/?]+/u);
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByText("STUDENT-CONVERSATION-BODY", { exact: true }).last()
    ).toBeVisible();
    await expect(page.getByText("Read-only conversation")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Send message" })
    ).toHaveCount(0);

    const storedApplication = await db.application.findUniqueOrThrow({
      where: { id: application.id },
    });

    expect(storedApplication.resumeFileId).toBe(resume.id);
    expect(storedApplication.documentsSnapshot).toStrictEqual(
      application.documentsSnapshot
    );

    const messageFiles = await db.threadMessageFile.count({
      where: {
        message: {
          thread: {
            slug: threadSlug,
          },
        },
      },
    });

    expect(messageFiles).toBeGreaterThan(0);
  } finally {
    await db.$disconnect();
  }
});

test("only the assigned Adviser can answer a student notice question", async ({
  page,
}) => {
  test.setTimeout(180_000);

  const url = guardE2eDatabase(e2eDatabaseUrl());
  await seedApplicationE2eFixture(url);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const student = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-role-student" },
    });

    const adviser = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-role-adviser" },
    });

    const admin = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-admin" },
    });

    const { programId, termId } = await db.enrollment.findFirstOrThrow({
      where: { studentId: student.id },
    });

    const assignment = await db.adviserAssignment.create({
      data: {
        adviserId: adviser.id,
        assignedById: admin.id,
        programId,
        termId,
        slug: "question-assignment",
      },
    });

    await db.announcement.create({
      data: {
        authorId: adviser.id,
        programId,
        termId,
        body: "Bring your logbook.",
        publishAt: new Date(),
        scopeType: "program",
        slug: "question-notice",
        audienceResolved: true,
        announcementReceipts: { create: { userId: student.id } },
        status: "published",
        title: "Logbook check",
      },
    });
    await useSession(page, db, student.id);
    await page.goto("/student/announcements/question-notice");
    await page.getByRole("link", { name: "Ask a question" }).click();
    await page.getByLabel("Your question").fill("Can I bring a digital copy?");
    await page.getByRole("button", { name: "Send question" }).click();
    await expect(
      page.getByText("Can I bring a digital copy?").first()
    ).toBeVisible();
    await useSession(page, db, adviser.id);
    await page.goto("/adviser/questions");
    await page.getByRole("link", { name: /Logbook check/u }).click();
    await page.getByLabel("Private reply").fill("Yes, bring the PDF.");
    await page.getByRole("button", { name: "Send reply" }).click();
    await expect(page.getByText("Yes, bring the PDF.")).toBeVisible();
    await db.adviserAssignment.update({
      where: { id: assignment.id },
      data: { revokedAt: new Date() },
    });
    const denied = await page.reload();
    expect(denied?.status()).toBe(404);
    await expect(page.getByText("Can I bring a digital copy?")).toHaveCount(0);
  } finally {
    await db.$disconnect();
  }
});
