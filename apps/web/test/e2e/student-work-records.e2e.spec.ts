import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { createPrismaClient } from "@catalyst-v2/db";
import type { Page } from "@playwright/test";

import { gotoSettled, signInAsAdviser, signInWithMfa } from "./admin.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expect, test } from "./rate-limit.fixture";
import {
  STUDENT_WORK_RECORDS_COMPANY,
  seedStudentWorkRecordsFixture,
} from "./student-work-records.fixture";

type WorkRecordsCredentials = Awaited<
  ReturnType<typeof seedStudentWorkRecordsFixture>
>["credentials"];

const signInStudent = async (
  page: Page,
  credentials: WorkRecordsCredentials
) => {
  await signInWithMfa(page, {
    email: credentials.email,
    home: credentials.home,
    password: credentials.password,
    role: credentials.role,
  });
};

const pdfBytes = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n"
);

const pdfNames = [
  "signed-overtime-letter.pdf",
  "evaluated.pdf",
  "draft.pdf",
  "revised.pdf",
] as const;

let pdfDirectory: string;

test.beforeAll(async () => {
  pdfDirectory = await mkdtemp(path.join(tmpdir(), "catalyst-e2e-pdf-"));

  await Promise.all(
    pdfNames.map(async (name) => {
      await writeFile(path.join(pdfDirectory, name), pdfBytes);
    })
  );
});

test.afterAll(async () => {
  await rm(pdfDirectory, { force: true, recursive: true });
});

test("student checks credit, reads holds and sees template variants", async ({
  page,
}) => {
  const { credentials, placementSlug } =
    await seedStudentWorkRecordsFixture(e2eDatabaseUrl());

  await signInStudent(page, credentials);
  await gotoSettled(page, `/student/records/${placementSlug}`);

  await page.getByRole("link", { name: "Work credit summary" }).click();
  await page.waitForLoadState("networkidle");

  await expect(
    page.getByRole("heading", { name: "Work credit summary", exact: true })
  ).toBeVisible();
  await Promise.all(
    [
      "Rendered",
      "Verified",
      "Pending",
      "Credit withheld",
      "Credited",
      "Remaining",
    ].map(async (label) => {
      await expect(page.getByText(label, { exact: true })).toBeVisible();
    })
  );
  await expect(
    page.locator("p").filter({ hasText: "PEF threshold:" })
  ).toContainText("10 h");
  await expect(
    page.locator("p").filter({ hasText: "PEF threshold:" })
  ).toContainText("Unlocked");
  await expect(page.locator("main#student-content")).not.toContainText(
    credentials.email
  );

  await gotoSettled(page, `/student/records/${placementSlug}/holds`);
  await expect(
    page.getByRole("heading", { name: "Placement holds", exact: true })
  ).toBeVisible();
  await expect(page.getByText("A formal hold is active")).toBeVisible();
  await expect(page.getByText("Company restriction").first()).toBeVisible();
  await expect(
    page.getByText("Company safety drill closed the host office.")
  ).toBeVisible();
  await expect(page.locator("main#student-content")).not.toContainText(
    credentials.email
  );

  await gotoSettled(page, "/student/templates");
  await expect(
    page.getByRole("heading", { name: "Forms and templates", exact: true })
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "MOA" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "General endorsement letter" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Named endorsement letter" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", {
      name: "Download General endorsement letter template",
    })
  ).toHaveAttribute(
    "href",
    /\/student\/templates\/file\/endorsement_letter\?variant=general/u
  );
  await expect(
    page.getByRole("link", {
      name: "Download Named endorsement letter template",
    })
  ).toHaveAttribute(
    "href",
    /\/student\/templates\/file\/endorsement_letter\?variant=named/u
  );

  await expect(
    page.getByText("Fallback endorsement for unassigned sections.")
  ).toHaveCount(0);
  await expect(
    page.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: "Named endorsement letter" }),
    })
  ).toContainText("Version 2");

  const downloads = await Promise.all(
    ["general", "named"].map(async (variant) => {
      const response = await page.request.get(
        `/student/templates/file/endorsement_letter?variant=${variant}`,
        { maxRedirects: 0 }
      );

      return response;
    })
  );

  for (const download of downloads) {
    expect(download.status()).toBe(303);
    expect(download.headers()["location"]).toMatch(/^\/files\//u);
  }
});

test("student submits a signed overtime letter", async ({ page }) => {
  const { credentials, placementSlug } =
    await seedStudentWorkRecordsFixture(e2eDatabaseUrl());

  await signInStudent(page, credentials);
  await gotoSettled(page, `/student/records/${placementSlug}/overtime`);
  await expect(
    page.getByRole("heading", { name: "Overtime letters", exact: true })
  ).toBeVisible();
  await expect(page.getByText("Pending adviser review").first()).toBeVisible();
  await expect(
    page.getByText("Approved by shift supervisor.").first()
  ).toBeVisible();

  await page.getByRole("button", { name: "Submit overtime letter" }).click();
  await expect(page.getByText("Choose a valid date.").first()).toBeVisible();

  await page.getByLabel("Coverage start date").fill("2026-11-10");
  await page.getByLabel("Coverage end date (optional)").fill("2026-11-11");
  await page.getByLabel("Maximum overtime minutes (optional)").fill("90");
  await page
    .getByLabel("Conditions or limits (optional)")
    .fill("Approved for inventory night shift.");
  await page.getByRole("button", { name: "Submit overtime letter" }).click();
  await expect(
    page.getByText("Choose the signed overtime letter PDF.").first()
  ).toBeVisible();

  await page
    .getByLabel("Signed overtime letter PDF")
    .setInputFiles(path.join(pdfDirectory, "signed-overtime-letter.pdf"));
  await page.getByRole("button", { name: "Submit overtime letter" }).click();

  await expect(
    page.getByRole("status").getByText("Overtime letter submitted")
  ).toBeVisible();
  await expect(page.getByText(/pending adviser review/u).first()).toBeVisible();

  const newLetter = page
    .getByRole("article")
    .filter({ hasText: "Approved for inventory night shift." });

  await expect(newLetter).toBeVisible();
  await expect(newLetter).toContainText("1 h 30 min (90 minutes)");
  await expect(newLetter).toContainText("Nov 10, 2026 to Nov 11, 2026");
  await expect(page.locator("main#student-content")).not.toContainText(
    credentials.email
  );

  const db = createPrismaClient({
    DATABASE_URL: guardE2eDatabase(e2eDatabaseUrl()),
  });

  try {
    const placement = await db.orm.public.Placement.where({
      slug: placementSlug,
    })
      .select("id")
      .firstOrThrow();

    const letters = await db.orm.public.OvertimeAuthorization.where({
      placementId: placement.id,
    })
      .select("coveredFrom", "maxMinutes", "status")
      .all();

    expect(letters).toHaveLength(2);
    expect(
      letters.filter(
        (letter) =>
          letter.status === "pending" &&
          letter.maxMinutes === 90 &&
          letter.coveredFrom.startsWith("2026-11-10")
      )
    ).toHaveLength(1);
  } finally {
    await db.close();
  }
});

test("student saves Ledger details and proposes non-covering MOA terms", async ({
  page,
}) => {
  const { credentials, placementSlug } =
    await seedStudentWorkRecordsFixture(e2eDatabaseUrl());

  await signInStudent(page, credentials);
  await gotoSettled(page, `/student/records/${placementSlug}/ledger`);

  await expect(
    page.getByRole("heading", { name: "Apprentice Ledger", exact: true })
  ).toBeVisible();
  await expect(page.getByText("No official credit is added")).toBeVisible();
  await expect(
    page.getByText(STUDENT_WORK_RECORDS_COMPANY).first()
  ).toBeVisible();
  await expect(page.getByText("Work Records Student").first()).toBeVisible();
  await expect(page.locator("main#student-content")).not.toContainText(
    credentials.email
  );

  await page
    .getByLabel("Private details (optional)")
    .fill("Emergency contact: (02) 8123-4567.");
  await page.getByRole("button", { name: "Add department period" }).click();
  await page.getByLabel("Department", { exact: true }).fill("Software team");
  await page.getByLabel("Start date", { exact: true }).fill("2026-11-02");
  await page.getByLabel("End date (optional)").fill("2026-11-30");
  await page.getByLabel("Notes (optional)").fill("Software team rotation.");
  await page.getByRole("button", { name: "Save Ledger details" }).click();

  await expect(
    page.getByRole("status").getByText("Ledger details saved")
  ).toBeVisible();
  await expect(
    page.getByRole("status").getByText(/adds no official credit/iu)
  ).toBeVisible();

  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByLabel("Private details (optional)")).toHaveValue(
    "Emergency contact: (02) 8123-4567."
  );
  await expect(page.getByLabel("Department", { exact: true })).toHaveValue(
    "Software team"
  );

  await page.getByRole("link", { name: "Print Ledger" }).click();
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveURL(/\/ledger\/print$/u);
  await expect(
    page.getByRole("heading", { name: "Apprentice Ledger", exact: true })
  ).toBeVisible();
  await expect(
    page.getByText(/does not add official credited time/iu)
  ).toBeVisible();
  await expect(
    page.getByText("Emergency contact: (02) 8123-4567.")
  ).toBeVisible();
  await expect(page.getByText("Software team rotation.")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.locator("main#student-content")).not.toContainText(
    credentials.email
  );

  await gotoSettled(page, `/student/records/${placementSlug}/moa`);
  await expect(
    page.getByRole("heading", { name: "MOA terms", exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("A proposal is a non-covering draft")
  ).toBeVisible();
  await expect(
    page.getByText("Blank school MOA template").first()
  ).toBeVisible();

  const templateLink = page.getByRole("link", {
    name: /Open blank MOA template/u,
  });

  await expect(templateLink).toHaveAttribute(
    "href",
    /\/student\/templates\/file\/memorandum_of_agreement/u
  );

  await page.getByRole("combobox", { name: "Proposal type" }).click();
  await page
    .getByRole("option", { name: "Company-authored MOA terms" })
    .click();
  await page
    .getByLabel("Agreement reference (optional)")
    .fill("COMPANY-MOA-01");
  await page
    .getByLabel("Proposed terms or changes")
    .fill("Company grants eight weeks of supervised OJT with standard hours.");
  await page.getByRole("button", { name: "Submit MOA proposal" }).click();

  await expect(
    page
      .getByRole("status")
      .getByText("MOA proposal submitted — non-covering draft")
  ).toBeVisible();
  await expect(
    page.getByRole("status").getByText(/grants no attendance/iu)
  ).toBeVisible();

  const proposal = page
    .getByRole("article")
    .filter({ hasText: "Company-authored MOA terms" });

  await expect(proposal).toBeVisible();
  await expect(proposal).toContainText("Non-covering draft");
  await expect(proposal).toContainText("Non-covering document");
  await expect(proposal).toContainText("COMPANY-MOA-01");
  await expect(proposal).toContainText(
    "Company grants eight weeks of supervised OJT with standard hours."
  );
  await expect(proposal).toContainText("This proposal is not MOA coverage.");
  await expect(page.locator("main#student-content")).not.toContainText(
    credentials.email
  );

  await page.reload({ waitUntil: "networkidle" });
  await expect(
    page.getByRole("article").filter({
      hasText:
        "Company grants eight weeks of supervised OJT with standard hours.",
    })
  ).toBeVisible();
});

test("adviser records physical delivery and student prepares final evidence at the locked target", async ({
  page,
  browser,
}) => {
  const { credentials, moaRequirementSlug, placementSlug, runKey } =
    await seedStudentWorkRecordsFixture(e2eDatabaseUrl());

  const db = createPrismaClient({
    DATABASE_URL: guardE2eDatabase(e2eDatabaseUrl()),
  });

  await db.orm.public.Placement.where({ slug: placementSlug }).updateFirst({
    officialCompletionDate: null,
    requiredHoursSnapshot: 16,
  });
  await signInAsAdviser(page);
  await gotoSettled(page, `/adviser/placements/${placementSlug}`);
  await expect(page.getByLabel("Certified hours")).toBeVisible();
  await page.getByLabel("Certified hours").fill("486");
  await page
    .getByRole("checkbox", { name: /I received the physical certificate/u })
    .click();
  await page.getByRole("button", { name: "Record receipt" }).click();
  await expect(page.getByText(/486 certified hours/u).first()).toBeVisible();
  const adviser = page;
  const evaluations = `/adviser/placements/${placementSlug}/pef`;
  const studentPef = `/student/records/${placementSlug}/pef`;
  await gotoSettled(adviser, evaluations);
  await adviser.getByRole("button", { name: "Mark as signed" }).click();
  await expect(
    adviser.getByText(/The Adviser signed the paper form/u)
  ).toBeVisible();
  const student = await browser.newPage({ baseURL });

  await signInStudent(student, credentials);
  await gotoSettled(student, `/student/records/${placementSlug}`);
  await expect(student.getByText(/486 certified hours/u).first()).toBeVisible();
  await expect(
    student.getByText("Requirement satisfied").first()
  ).toBeVisible();
  await gotoSettled(student, `/student/records/${placementSlug}/credit`);
  await expect(
    student.getByRole("link", { name: "View printable PEF" })
  ).toBeVisible();
  await gotoSettled(student, studentPef);
  await student
    .getByLabel("Evaluated PEF scan")
    .setInputFiles(path.join(pdfDirectory, "evaluated.pdf"));
  await student.getByRole("button", { name: "Submit scan" }).click();
  await expect(student.getByText(/awaiting Adviser review/u)).toBeVisible();
  await gotoSettled(adviser, evaluations);
  const scan = adviser.waitForEvent("download");
  await adviser.getByRole("link", { name: /Download scan 1/u }).click();
  const evaluation = await scan;
  expect(evaluation.suggestedFilename()).toBe("evaluation.pdf");

  const denied = await student.request.get("/adviser/placements/export/pef", {
    maxRedirects: 0,
  });

  expect(denied.ok()).toBeFalsy();
  await adviser
    .getByRole("checkbox", { name: "The company signed the rating" })
    .click();
  await adviser.getByLabel("Score out of 100").fill("92");
  await adviser.getByRole("button", { name: "Record score" }).click();
  await expect(adviser.getByText(/92 out of 100/u).first()).toBeVisible();
  await gotoSettled(student, studentPef);
  await expect(student.getByText(/92 out of 100/u).first()).toBeVisible();
  await gotoSettled(adviser, "/adviser/placements");
  await adviser.locator("#view").click();
  await adviser.getByRole("option", { name: "PEF", exact: true }).click();
  const report = adviser.waitForEvent("download");
  await adviser.getByRole("link", { name: "Download Excel" }).click();
  const savedReport = await report;
  expect(savedReport.suggestedFilename()).toBe("pef.xlsx");
  await gotoSettled(student, "/student/narrative");
  await expect(
    student.getByRole("heading", { name: "Supporting documents" })
  ).toBeVisible();

  const download = student.getByRole("button", {
    name: /Download selected files/u,
  });

  await expect(download).toBeDisabled();
  await student
    .getByRole("checkbox", { name: /initial-clearance.pdf/u })
    .first()
    .click();
  await expect(download).toBeEnabled();
  const upload = student.getByLabel("Narrative PDF");
  await upload.setInputFiles(path.join(pdfDirectory, "draft.pdf"));
  await student.getByRole("button", { name: "Save draft" }).click();
  await expect(
    student.getByRole("link", { name: "Preview PDF" })
  ).toBeVisible();
  await upload.setInputFiles(path.join(pdfDirectory, "revised.pdf"));
  await student.getByRole("button", { name: "Replace draft" }).click();
  await expect(
    student.getByText("revised.pdf", { exact: false }).first()
  ).toBeVisible();
  await student.getByRole("button", { name: "Submit Narrative" }).click();
  await expect(
    student.getByRole("button", { name: "Replace draft" })
  ).toHaveCount(0);
  await expect(student.getByText(/revised.pdf/u).first()).toBeVisible();

  await gotoSettled(adviser, `/adviser/placements/${placementSlug}/narrative`);
  await adviser.getByRole("button", { name: "Approve pre-check" }).click();
  await adviser.getByRole("button", { name: "Receive and approve" }).click();
  await expect(
    adviser.getByRole("heading", { name: "Softbound received and approved" })
  ).toBeVisible();
  await gotoSettled(student, "/student/narrative");
  await expect(
    student.getByRole("heading", { name: "Softbound received and approved" })
  ).toBeVisible();
  const completionPath = `/adviser/placements/${placementSlug}/completion`;
  await gotoSettled(adviser, completionPath);
  await adviser.getByRole("checkbox").click();
  await adviser.getByRole("button", { name: "Approve Ledger" }).click();
  await expect(
    adviser.getByText("Physical Apprentice Ledger approved.")
  ).toBeVisible();

  const current = await db.orm.public.Placement.where({
    slug: placementSlug,
  }).firstOrThrow();

  const placementId = current.id;
  await db.orm.public.TimeRecord.where({
    placementId,
    status: "draft",
  }).deleteAll();
  await db.orm.public.PlacementHold.where({ placementId }).deleteAll();
  await db.orm.public.OvertimeAuthorization.where({
    placementId,
  }).updateAndCount({
    status: "denied",
  });

  const moa = await db.orm.public.Requirement.where({
    slug: moaRequirementSlug,
  }).firstOrThrow();

  await db.orm.public.DocumentSubmission.create({
    placementId,
    studentId: current.studentId,
    slug: `completion-moa-${runKey}`,
    requirementId: moa.id,
    status: "waived",
  });

  const war = await db.orm.public.WeeklyReport.create({
    placementId,
    studentId: current.studentId,
    slug: `complete-war-${runKey}`,
    weekStartDate: "2026-11-01",
    weekEndDate: "2026-11-07",
    summary: "Verified work",
    status: "approved",
  });

  await gotoSettled(adviser, "/adviser/placements");
  await adviser
    .getByRole("link", { name: "Review completion" })
    .first()
    .click();
  await expect(
    adviser.getByRole("heading", { name: "Pending completion review" })
  ).toBeVisible();

  await gotoSettled(student, `/student/records/${placementSlug}`);
  await expect(
    student.getByText("Pending completion review").first()
  ).toBeVisible();

  const response = await db.transaction(async (tx) => {
    await tx.orm.public.WeeklyReport.where({ id: war.id }).updateFirst({
      status: "needs_revision",
    });

    const attempt = adviser.request.post(`${completionPath}?/review`, {
      headers: { origin: baseURL },
      form: { decision: "complete", confirm: "yes" },
    });

    return { attempt };
  });

  const rejected = await response.attempt;
  expect(rejected.status()).toBe(409);
  await db.orm.public.WeeklyReport.where({ id: war.id }).updateFirst({
    status: "approved",
  });
  await adviser.getByRole("checkbox").click();
  await adviser.getByRole("button", { name: "Mark as Completed" }).click();
  await expect(
    adviser.getByRole("heading", { name: "Completed · Read-only" })
  ).toBeVisible();
  await gotoSettled(student, `/student/records/${placementSlug}`);
  await expect(
    student.getByText(/Official completion date:/u).first()
  ).toBeVisible();
  await db.close();
  await student.close();
});

test("graduate retains read-only records until account expiry", async ({
  page,
}) => {
  const { credentials, placementSlug, runKey } =
    await seedStudentWorkRecordsFixture(e2eDatabaseUrl(), true);

  const db = createPrismaClient({
    DATABASE_URL: guardE2eDatabase(e2eDatabaseUrl()),
  });

  const placement = await db.orm.public.Placement.where({
    slug: placementSlug,
  }).updateFirst({ status: "completed", completedAt: new Date() });

  if (placement === null) {
    throw new Error("Missing graduate placement.");
  }

  const where = { studentId: placement.studentId };
  await db.orm.public.Enrollment.where(where).updateAndCount({
    status: "graduated",
    graduationDate: new Date().toISOString().slice(0, 10),
  });

  await signInWithMfa(page, {
    email: credentials.email,
    password: credentials.password,
    home: "/student/records",
    role: "student",
  });
  await expect(
    page.getByText("Graduate access", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Explore internships" })
  ).toHaveCount(0);
  await gotoSettled(page, `/student/records/${placementSlug}`);
  await page.getByRole("link", { name: "Work credit summary" }).click();
  await expect(
    page.getByRole("heading", { name: "Work credit summary", exact: true })
  ).toBeVisible();
  const blocked = await page.request.get("/student/postings");
  expect(blocked.status()).toBe(403);

  const mutation = await page.request.post(
    "/student/requests/new?/createPlacement",
    { headers: { origin: baseURL }, form: {} }
  );

  expect(mutation.status()).toBe(403);

  const resumeSlug = `graduate-resume-${runKey}`;

  const resume = await db.orm.public.File.upsert({
    create: {
      slug: resumeSlug,
      mimeType: "application/pdf",
      originalFilename: "Resume.pdf",
      scanStatus: "clean",
      sizeBytes: 4096n,
      storageKey: `e2e/${resumeSlug}.pdf`,
      uploadedById: placement.studentId,
    },
    update: { uploadedById: placement.studentId },
    conflictOn: ["slug"],
  });

  await db.orm.public.StudentProfile.where({
    userId: placement.studentId,
  }).updateFirst({ resumeFileId: resume.id });

  const own = await page.request.get(`/student/files/${resumeSlug}`, {
    maxRedirects: 0,
  });

  expect(own.status()).toBe(303);
  expect(own.headers()["location"]).toMatch(/^\/files\//u);

  const missing = await page.request.get(
    "/student/files/e2e-student-workrecords-missing-file",
    { maxRedirects: 0 }
  );

  expect(missing.status()).toBe(404);
  await gotoSettled(page, "/student/documents");
  await expect(page.locator("main form")).toHaveCount(0);
  await gotoSettled(page, "/student/requests/new?type=correction");
  await expect(
    page.getByRole("button", { name: "Submit correction request" })
  ).toBeVisible();
  await gotoSettled(page, "/student/security");
  await expect(
    page.getByText("Graduate access", { exact: true })
  ).toBeVisible();
  await db.orm.public.Enrollment.where(where).updateAndCount({
    graduationDate: "2020-08-31",
  });
  await page.goto("/student/records");
  await expect(page).toHaveURL(/\/login/u);

  const login = await page.request.post("/api/auth/sign-in/email", {
    headers: { origin: baseURL },
    data: {
      email: credentials.email,
      password: credentials.password,
    },
  });

  expect(login.status()).toBe(401);

  const expiredFile = await page.request.get(
    own.headers()["location"] ?? "/files/missing",
    { maxRedirects: 0 }
  );

  expect(expiredFile.status()).toBe(404);
  await db.close();
});
