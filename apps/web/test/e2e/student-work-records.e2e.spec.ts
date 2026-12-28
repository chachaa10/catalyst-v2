import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { gotoSettled, signInWithMfa } from "./admin.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";
import {
  STUDENT_WORK_RECORDS_COMPANY,
  STUDENT_WORK_RECORDS_EMAIL,
  STUDENT_WORK_RECORDS_PASSWORD,
  STUDENT_WORK_RECORDS_USER,
  seedStudentWorkRecordsFixture,
} from "./student-work-records.fixture";

const signInStudent = async (page: Page) => {
  await signInWithMfa(page, {
    email: STUDENT_WORK_RECORDS_EMAIL,
    home: STUDENT_WORK_RECORDS_USER.home,
    password: STUDENT_WORK_RECORDS_PASSWORD,
    role: "student",
  });
};

const pdfBytes = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n"
);

test("student checks credit, reads holds and sees template variants", async ({
  page,
}) => {
  test.setTimeout(180_000);

  const { placementSlug } =
    await seedStudentWorkRecordsFixture(e2eDatabaseUrl());

  await signInStudent(page);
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
    STUDENT_WORK_RECORDS_EMAIL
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
    STUDENT_WORK_RECORDS_EMAIL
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
  test.setTimeout(180_000);

  const { placementSlug } =
    await seedStudentWorkRecordsFixture(e2eDatabaseUrl());

  await signInStudent(page);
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

  await page.getByLabel("Signed overtime letter PDF").setInputFiles({
    buffer: pdfBytes,
    mimeType: "application/pdf",
    name: "signed-overtime-letter.pdf",
  });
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
    STUDENT_WORK_RECORDS_EMAIL
  );

  const db = createPrismaClient({
    DATABASE_URL: guardE2eDatabase(e2eDatabaseUrl()),
  });

  try {
    const placement = await db.placement.findUniqueOrThrow({
      select: { id: true },
      where: { slug: placementSlug },
    });

    const letters = await db.overtimeAuthorization.findMany({
      select: { coveredFrom: true, maxMinutes: true, status: true },
      where: { placementId: placement.id },
    });

    expect(letters).toHaveLength(2);
    expect(
      letters.filter(
        (letter) =>
          letter.status === "pending" &&
          letter.maxMinutes === 90 &&
          letter.coveredFrom.toISOString().startsWith("2026-11-10")
      )
    ).toHaveLength(1);
  } finally {
    await db.$disconnect();
  }
});

test("student saves Ledger details and proposes non-covering MOA terms", async ({
  page,
}) => {
  test.setTimeout(180_000);

  const { placementSlug } =
    await seedStudentWorkRecordsFixture(e2eDatabaseUrl());

  await signInStudent(page);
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
    STUDENT_WORK_RECORDS_EMAIL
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
    STUDENT_WORK_RECORDS_EMAIL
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
    STUDENT_WORK_RECORDS_EMAIL
  );

  await page.reload({ waitUntil: "networkidle" });
  await expect(
    page.getByRole("article").filter({
      hasText:
        "Company grants eight weeks of supervised OJT with standard hours.",
    })
  ).toBeVisible();
});
