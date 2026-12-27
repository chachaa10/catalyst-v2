import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { seedAuthRolesFixture } from "./auth-roles.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { createSignedSessionCookie } from "./session.fixture";

const postingSlug = "e2e-takedown-posting";
const applicationSlug = "e2e-takedown-application";

const seedPostingTakedownFixture = async () => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  const seeded = await seedAuthRolesFixture(url);
  const auditor = seeded.users.find((user) => user.role === "auditor");

  const student = seeded.users.find((user) => user.role === "student");

  if (!auditor || !student) {
    throw new Error("Missing role fixture");
  }

  const db = createPrismaClient({ DATABASE_URL: url });
  const now = new Date();
  const addDays = (days: number) => new Date(now.getTime() + days * 86_400_000);

  const representativeFields = {
    archivedAt: null,
    banned: false,
    birthday: new Date("2003-04-05"),
    email: "takedown.representative@catalyst.seed",
    emailVerified: true,
    gender: "Female",
    givenName: "Takedown",
    institutionId: seeded.institution.id,
    mustChangePassword: false,
    name: "Takedown Representative",
    phoneNumber: "09171234567",
    role: "company_representative" as const,
    status: "active" as const,
    surname: "Representative",
    termsPolicyId: seeded.termsPolicy.id,
  };

  const representative = await db.user.upsert({
    where: { slug: "e2e-takedown-rep" },
    create: { slug: "e2e-takedown-rep", ...representativeFields },
    update: representativeFields,
  });

  await db.policyAcceptance.upsert({
    where: {
      userId_termsPolicyId_privacyPolicyId: {
        privacyPolicyId: seeded.privacyPolicy.id,
        termsPolicyId: seeded.termsPolicy.id,
        userId: representative.id,
      },
    },
    create: {
      privacyPolicyId: seeded.privacyPolicy.id,
      termsPolicyId: seeded.termsPolicy.id,
      userId: representative.id,
    },
    update: {},
  });

  await db.auditLog.deleteMany({
    where: {
      OR: [
        { entitySlug: postingSlug },
        { entitySlug: { startsWith: "e2e-takedown-" } },
      ],
    },
  });
  await db.notification.deleteMany({
    where: {
      OR: [
        { subjectSlug: postingSlug },
        { subjectSlug: { startsWith: "e2e-takedown-" } },
      ],
    },
  });
  await db.job.deleteMany({
    where: { subjectSlug: { startsWith: "e2e-takedown-" } },
  });
  await db.application.deleteMany({ where: { slug: applicationSlug } });

  const company = await db.company.upsert({
    where: { slug: "e2e-takedown-company" },
    update: {
      archivedAt: null,
      employerUserId: representative.id,
      institutionId: seeded.institution.id,
      registeredName: "E2E Takedown Company",
      status: "verified",
    },
    create: {
      address: "Manila",
      contactEmail: representative.email,
      contactPhone: "12345",
      employerUserId: representative.id,
      industry: "Technology",
      institutionId: seeded.institution.id,
      registeredName: "E2E Takedown Company",
      slug: "e2e-takedown-company",
      source: "employer_registered",
      status: "verified",
    },
  });

  await db.companyBranch.createMany({
    data: [
      { address: "Manila", companyId: company.id },
      { address: "Quezon City", companyId: company.id },
    ],
    skipDuplicates: true,
  });

  await db.companyRepresentative.upsert({
    where: { slug: "e2e-takedown-representative" },
    update: {
      companyId: company.id,
      email: representative.email,
      fullName: representative.name,
      isAuthorizedRepresentative: true,
      status: "active",
      userId: representative.id,
    },
    create: {
      companyId: company.id,
      email: representative.email,
      fullName: representative.name,
      isAuthorizedRepresentative: true,
      jobTitle: "Director",
      slug: "e2e-takedown-representative",
      status: "active",
      userId: representative.id,
    },
  });

  const term =
    (await db.academicTerm.findFirst({
      where: { institutionId: seeded.institution.id, status: "active" },
    })) ??
    (await db.academicTerm.create({
      data: {
        academicYear: "2098-2099",
        code: "E2E-TAKEDOWN-2098",
        endDate: addDays(180),
        institutionId: seeded.institution.id,
        name: "E2E Takedown Term",
        semester: "second",
        slug: "e2e-takedown-term",
        startDate: addDays(-30),
        status: "active",
      },
    }));

  const program = await db.program.upsert({
    where: { slug: "e2e-takedown-bsit" },
    update: { archivedAt: null },
    create: {
      abbreviation: "BSIT",
      institutionId: seeded.institution.id,
      name: "BS Information Technology",
      ojtStartYear: 3,
      requiredHoursDefault: 300,
      slug: "e2e-takedown-bsit",
      totalYearLevels: 4,
    },
  });

  const section = await db.section.upsert({
    where: { slug: "e2e-takedown-bsit-3a" },
    update: { programId: program.id, termId: term.id },
    create: {
      generatedName: "BSIT 3-A",
      programId: program.id,
      sectionIdentifier: "A",
      slug: "e2e-takedown-bsit-3a",
      termId: term.id,
      yearLevel: 3,
    },
  });

  await db.studentProfile.upsert({
    where: { userId: student.id },
    update: { studentId: "20261220" },
    create: { studentId: "20261220", userId: student.id },
  });

  const enrollment = await db.enrollment.upsert({
    where: { slug: "e2e-takedown-enrollment" },
    update: { programId: program.id, sectionId: section.id, termId: term.id },
    create: {
      programId: program.id,
      sectionId: section.id,
      slug: "e2e-takedown-enrollment",
      studentId: student.id,
      termId: term.id,
      yearLevel: 3,
    },
  });

  const posting = await db.posting.upsert({
    where: { slug: postingSlug },
    update: {
      archivedAt: null,
      availableSlots: 3,
      closedAt: null,
      companyId: company.id,
      createdById: representative.id,
      deadline: addDays(30),
      description: "Build and test software applications with the team.",
      expectedStartDate: addDays(35),
      location: "Manila",
      positionTitle: "E2E Takedown Posting",
      publishedAt: now,
      reviewReason: null,
      status: "published",
      takedownAt: null,
      takedownCategory: null,
      takedownExplanation: null,
      takedownRequestedAt: null,
      takedownReviewNote: null,
      takedownReviewedAt: null,
      takedownReviewedById: null,
      takedownStatus: null,
      takenDownById: null,
    },
    create: {
      availableSlots: 3,
      companyId: company.id,
      createdById: representative.id,
      deadline: addDays(30),
      description: "Build and test software applications with the team.",
      eligibleAllPrograms: true,
      expectedStartDate: addDays(35),
      location: "Manila",
      positionTitle: "E2E Takedown Posting",
      publishedAt: now,
      slug: postingSlug,
      status: "published",
      workArrangement: "onsite",
    },
  });

  await db.postingProgram.deleteMany({ where: { postingId: posting.id } });
  await db.postingProgram.create({
    data: { postingId: posting.id, programId: program.id },
  });

  await db.application.create({
    data: {
      enrollmentId: enrollment.id,
      postingId: posting.id,
      slug: applicationSlug,
      status: "submitted",
      studentId: student.id,
    },
  });

  return { auditor, db, representative, student };
};

const signInWithCookie = async (
  page: Page,
  db: ReturnType<typeof createPrismaClient>,
  userId: bigint
) => {
  const cookie = await createSignedSessionCookie(db, userId);

  await page.context().addCookies([{ ...cookie, url: baseURL }]);
};

test("Auditor takes down a posting and the representative corrects and republishes it after review", async ({
  browser,
}) => {
  test.setTimeout(180_000);

  const { auditor, db, representative, student } =
    await seedPostingTakedownFixture();

  const auditorPage = await browser.newPage();
  const repPage = await browser.newPage();
  const studentPage = await browser.newPage();

  auditorPage.setDefaultTimeout(15_000);
  repPage.setDefaultTimeout(15_000);
  studentPage.setDefaultTimeout(15_000);

  try {
    await signInWithCookie(auditorPage, db, auditor.id);
    await auditorPage.goto("/auditor");
    await auditorPage.waitForLoadState("networkidle");
    await auditorPage
      .getByRole("link", { name: "Posting takedowns", exact: true })
      .click();
    await expect(
      auditorPage.getByRole("heading", { name: "Posting takedowns" })
    ).toBeVisible();
    await auditorPage
      .getByLabel("Search postings (optional)")
      .fill("E2E Takedown");
    await auditorPage.getByRole("button", { name: "Search" }).click();
    await auditorPage
      .getByRole("link", {
        name: "Review posting: E2E Takedown Posting",
      })
      .click();
    await auditorPage
      .getByRole("button", { name: "Take down posting", exact: true })
      .click();
    const takeDownDialog = auditorPage.getByRole("dialog");
    await expect(
      takeDownDialog.getByRole("heading", { name: "Take down this posting?" })
    ).toBeVisible();
    await takeDownDialog
      .getByRole("combobox", { name: "Category", exact: true })
      .click();
    await auditorPage
      .getByRole("option", { name: "Fraudulent recruitment", exact: true })
      .click();
    await takeDownDialog
      .getByLabel("Written explanation")
      .fill("The posting asks for recruitment fees.");
    await takeDownDialog
      .getByRole("button", { name: "Take down posting", exact: true })
      .click();
    await expect(takeDownDialog).toBeHidden();
    await expect(
      auditorPage.getByText(
        "Posting taken down. E2E Takedown Posting is hidden from students."
      )
    ).toBeVisible();
    await expect(auditorPage.getByText("Fraudulent recruitment")).toBeVisible();
    await expect(
      auditorPage.getByText("The posting asks for recruitment fees.")
    ).toBeVisible();

    await signInWithCookie(studentPage, db, student.id);
    await studentPage.goto("/student/notifications");
    await studentPage.waitForLoadState("networkidle");
    await expect(
      studentPage
        .getByText("An internship posting is no longer available")
        .first()
    ).toBeVisible();
    await expect(
      studentPage.getByText("The posting asks for recruitment fees.")
    ).toHaveCount(0);

    await signInWithCookie(repPage, db, representative.id);
    await repPage.goto("/company-representative");
    await repPage.waitForLoadState("networkidle");
    await repPage
      .getByRole("link", { name: "Internship postings", exact: true })
      .click();
    await expect(
      repPage.getByText("Fraudulent recruitment").first()
    ).toBeVisible();
    await expect(
      repPage.getByText("The posting asks for recruitment fees.").first()
    ).toBeVisible();
    await repPage
      .getByRole("link", { name: "Manage posting: E2E Takedown Posting" })
      .click();
    await expect(
      repPage.getByText(
        "Next step: Correct the posting and request Company Auditor review before republication."
      )
    ).toBeVisible();
    await repPage
      .getByLabel("Position title")
      .fill("E2E Takedown Posting Corrected");
    await repPage
      .getByLabel("Description")
      .fill("Corrected description of the internship role with no fees.");
    await repPage.getByRole("button", { name: "Save changes" }).click();
    await expect(
      repPage.getByText("Fields changed: Title, Description.")
    ).toBeVisible();
    await expect(
      repPage.getByText("E2E Takedown Posting → E2E Takedown Posting Corrected")
    ).toBeVisible();
    await repPage
      .getByRole("button", { name: "Request Auditor review" })
      .click();
    await expect(
      repPage.getByText("Correction sent to the Company Auditor.")
    ).toBeVisible();
    await expect(
      repPage.getByText("Posting takedown: Awaiting Auditor review")
    ).toBeVisible();

    await auditorPage.goto("/auditor/postings/e2e-takedown-posting");
    await auditorPage.waitForLoadState("networkidle");
    await expect(
      auditorPage.getByText("Posting takedown: Awaiting Auditor review")
    ).toBeVisible();
    await auditorPage
      .getByRole("combobox", { name: "Decision", exact: true })
      .click();
    await auditorPage
      .getByRole("option", {
        name: "Approve for republication",
        exact: true,
      })
      .click();
    await auditorPage
      .getByLabel("Review note (optional)")
      .fill("Correction reviewed.");
    await auditorPage.getByRole("button", { name: "Record review" }).click();
    await expect(
      auditorPage.getByText(
        "Correction approved. The representative can now republish E2E Takedown Posting Corrected."
      )
    ).toBeVisible();

    await repPage.reload();
    await repPage.waitForLoadState("networkidle");
    await expect(
      repPage.getByText("Posting takedown: Approved for republication")
    ).toBeVisible();
    await repPage
      .getByRole("button", { name: "Publish corrected posting" })
      .click();
    await expect(
      repPage.getByText(
        "Posting published: E2E Takedown Posting Corrected. Students can now discover it."
      )
    ).toBeVisible();
    await expect(
      repPage.getByText("Posting takedown: Approved for republication")
    ).toHaveCount(0);

    await repPage.getByRole("button", { name: "Close intake" }).click();
    const closeDialog = repPage.getByRole("dialog");
    await expect(
      closeDialog.getByRole("heading", {
        name: "Close intake for this posting?",
      })
    ).toBeVisible();
    await closeDialog.getByLabel("Closure reason").fill("Intake complete.");
    await closeDialog
      .getByRole("button", { name: "Close intake", exact: true })
      .click();
    await expect(closeDialog).toBeHidden();
    await expect(
      repPage.getByText(
        "Intake closed for E2E Takedown Posting Corrected. Existing applications, interviews, offers and confirmed placements continue."
      )
    ).toBeVisible();
  } finally {
    await auditorPage.close();
    await repPage.close();
    await studentPage.close();
    await db.$disconnect();
  }
});

test("mobile Auditor can take down a posting from the review page", async ({
  browser,
}) => {
  test.setTimeout(120_000);

  const { auditor, db } = await seedPostingTakedownFixture();

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });

  const page = await context.newPage();

  page.setDefaultTimeout(15_000);

  try {
    await signInWithCookie(page, db, auditor.id);
    await page.goto("/auditor/postings/e2e-takedown-posting");
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("heading", { name: "E2E Takedown Posting", exact: true })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Take down posting", exact: true })
      .click();
    const takeDownDialog = page.getByRole("dialog");
    await takeDownDialog
      .getByRole("combobox", { name: "Category", exact: true })
      .click();
    await page
      .getByRole("option", { name: "Misleading information", exact: true })
      .click();
    await takeDownDialog
      .getByLabel("Written explanation")
      .fill("The listed duties do not match the role.");
    await takeDownDialog
      .getByRole("button", { name: "Take down posting", exact: true })
      .click();
    await expect(takeDownDialog).toBeHidden();
    await expect(
      page.getByText(
        "Posting taken down. E2E Takedown Posting is hidden from students."
      )
    ).toBeVisible();
    await expect(page.getByText("Misleading information")).toBeVisible();
  } finally {
    await context.close();
    await db.$disconnect();
  }
});

test("a representative cancels a schedule and publishes registered branches after a failed schedule", async ({
  browser,
}) => {
  test.setTimeout(180_000);

  const { db, representative, student } = await seedPostingTakedownFixture();
  const repPage = await browser.newPage();
  const studentPage = await browser.newPage();

  try {
    await signInWithCookie(repPage, db, representative.id);
    await signInWithCookie(studentPage, db, student.id);

    await db.skill.upsert({
      create: {
        name: "Release testing",
        slug: "branch-publication-release-testing",
      },
      update: { archivedAt: null },
      where: { slug: "branch-publication-release-testing" },
    });
    await repPage.goto("/company-representative/postings/new");
    await repPage
      .getByLabel("Position title")
      .fill("Branch Publication Intern");
    await repPage
      .getByRole("button", { name: "Save draft", exact: true })
      .click();
    await expect(repPage).toHaveURL(/\/postings\/branch-publication-intern-/u);

    const { pathname } = new URL(repPage.url());
    const publishedSlug = pathname.slice(pathname.lastIndexOf("/") + 1);
    const studentUrl = `/student/postings/${publishedSlug}`;
    const privateLink = await studentPage.goto(studentUrl);
    expect(privateLink?.status()).toBe(404);

    await repPage
      .getByLabel("Description")
      .fill("Build and test software with the recruitment team.");
    await repPage
      .getByLabel("Responsibilities")
      .fill("Write tests and review changes with a mentor.");
    await repPage
      .getByLabel("Application deadline")
      .fill(new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10));
    await repPage.getByRole("checkbox", { name: "Allow all programs" }).click();
    await repPage
      .getByLabel("Allowance classification")
      .selectOption("with_allowance");
    await repPage.getByLabel("Target for Manila").fill("3");
    await repPage.getByLabel("Target for Quezon City").fill("2");
    await repPage.getByText("Skills (optional)", { exact: true }).click();
    await repPage
      .getByLabel("Release testing (optional)")
      .selectOption("preferred");
    await expect(
      repPage.getByText("Draft saved", { exact: true })
    ).toBeVisible();
    await repPage.reload();
    await expect(repPage.getByLabel("Target for Quezon City")).toHaveValue("2");
    await repPage.getByRole("button", { name: "Preview posting" }).click();
    await expect(
      repPage.getByRole("heading", { name: "Student preview" })
    ).toBeVisible();
    await expect(
      repPage.getByRole("article").getByText("With allowance", { exact: true })
    ).toBeVisible();

    const manilaTime = new Date(Date.now() + 32 * 3_600_000)
      .toISOString()
      .slice(0, 16);

    const schedule = async () => {
      await repPage
        .getByLabel("Publication date and time (Philippine time)")
        .fill(manilaTime);
      await repPage
        .getByRole("button", { name: "Schedule publication", exact: true })
        .click();
      await expect(
        repPage.getByRole("heading", { name: "Scheduled publication" })
      ).toBeVisible();
    };

    await schedule();
    const scheduledLink = await studentPage.goto(studentUrl);
    expect(scheduledLink?.status()).toBe(404);
    await repPage
      .getByRole("button", { name: "Cancel scheduled publication" })
      .click();
    await expect(
      repPage.getByText("The posting is a private draft.", { exact: false })
    ).toBeVisible();
    await repPage.getByRole("button", { name: "Preview posting" }).click();
    await schedule();

    const { companyId } = await db.posting.update({
      data: { publicationAt: new Date(Date.now() - 60_000) },
      where: { slug: publishedSlug },
    });

    await db.company.update({
      data: { status: "suspended" },
      where: { id: companyId },
    });

    const worker = await repPage.request.post("/api/internal/email-worker", {
      headers: {
        "x-catalyst-worker-secret": process.env.BETTER_AUTH_SECRET ?? "",
      },
    });

    expect(worker.ok()).toBe(true);
    await db.company.update({
      data: { status: "verified" },
      where: { id: companyId },
    });

    const failedLink = await studentPage.goto(studentUrl);
    expect(failedLink?.status()).toBe(404);
    await repPage.reload();
    await expect(
      repPage.getByText("Scheduled publication failed", { exact: true })
    ).toBeVisible();
    await repPage.getByRole("button", { name: "Preview posting" }).click();
    await expect(
      repPage.getByRole("heading", { name: "Student preview" })
    ).toBeVisible();
    await expect(
      repPage.getByRole("button", { name: "Schedule publication", exact: true })
    ).toHaveCount(0);
    await repPage
      .getByRole("button", { name: "Publish posting", exact: true })
      .click();

    await expect(
      repPage.getByText("Students can now discover it.", { exact: false })
    ).toBeVisible();
    await studentPage.goto(studentUrl);
    await expect(
      studentPage.getByRole("heading", {
        name: "Branch Publication Intern",
        exact: true,
      })
    ).toBeVisible();
    await expect(
      studentPage.getByText("With allowance", { exact: true })
    ).toBeVisible();
    await expect(
      studentPage.getByText("Release testing", { exact: true })
    ).toBeVisible();
    await expect(
      studentPage.getByText(
        "Manila · Target 3 · Accepting applications through"
      )
    ).toBeVisible();
    await expect(
      studentPage.getByText(
        "Quezon City · Target 2 · Accepting applications through"
      )
    ).toBeVisible();

    const manila = await db.postingBranch.findFirstOrThrow({
      where: { posting: { slug: publishedSlug }, target: 3 },
    });

    await db.postingBranch.update({
      where: { id: manila.id },
      data: { targetReachedAt: new Date() },
    });
    await repPage.reload();
    await repPage
      .getByRole("button", { name: "Keep open", exact: true })
      .click();
    await expect(
      repPage.getByText("Removed the target cutoff for Manila.", {
        exact: false,
      })
    ).toBeVisible();
    await expect(
      repPage.getByRole("button", { name: "Keep open", exact: true })
    ).toHaveCount(0);
  } finally {
    await repPage.close();
    await studentPage.close();
    await db.$disconnect();
  }
});
