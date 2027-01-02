import { createPrismaClient } from "@catalyst-v2/db";

import { gotoSettled, signInAsAdviser, signInWithMfa } from "./admin.fixture";
import { baseURL, e2eDatabaseUrl } from "./env";
import { seedPhase6AdviserFixture } from "./phase-6-adviser.fixture";
import { expect, test } from "./rate-limit.fixture";

const pdfBytes = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n"
);

test("adviser reviews MOA proposals, confirms coverage, sets requirement modes and manages holds and overtime", async ({
  page,
}) => {
  test.setTimeout(180_000);

  const fixture = await seedPhase6AdviserFixture(e2eDatabaseUrl());

  await signInAsAdviser(page);
  await gotoSettled(page, "/adviser/placements");
  await expect(
    page.getByRole("heading", { name: "Students and work records" })
  ).toBeVisible();
  await expect(page.getByText(fixture.studentName).first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText(fixture.studentEmail);

  await gotoSettled(
    page,
    `/adviser/placements/${encodeURIComponent(fixture.placementSlug)}`
  );
  await expect(
    page.getByRole("heading", { name: fixture.studentName })
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText(fixture.studentEmail);

  const proposal = page
    .getByRole("article")
    .filter({ hasText: "Proposed revision to the school MOA terms" });

  await proposal.getByLabel("Rejection reason").fill("no");
  await proposal.getByRole("button", { name: "Reject proposal" }).click();
  await expect(
    proposal
      .getByText("Enter a rejection reason with five characters or more.")
      .first()
  ).toBeVisible();

  await proposal.getByRole("button", { name: "Approve proposal" }).click();
  await expect(
    proposal
      .getByRole("status")
      .getByText(/Approved the proposed revision proposal/u)
  ).toBeVisible();

  await page.getByRole("button", { name: "Confirm MOA coverage" }).click();
  await expect(
    page.getByText("Enter the date the coverage starts.").first()
  ).toBeVisible();
  await expect(
    page.getByText("Check that the MOA is notarized.").first()
  ).toBeVisible();

  await page.getByLabel("Covered from").fill("2026-11-02");
  await page.getByLabel("Covered until (optional)").fill("2026-12-31");
  await page
    .getByLabel("Link reviewed MOA proposal (optional)")
    .selectOption(fixture.approvedProposalSlug);
  await page.getByRole("checkbox", { name: "Notarized" }).click();
  await page.getByRole("button", { name: "Confirm MOA coverage" }).click();
  await expect(
    page
      .getByRole("status")
      .getByText(
        /Confirmed notarized MOA coverage from Nov 2, 2026 to Dec 31, 2026/u
      )
  ).toBeVisible();
  await expect(page.getByText(/PHASE6-MOA-APPROVED/u).first()).toBeVisible();

  const requirementCard = page.locator(
    `[data-requirement-slug="${fixture.requirementSlug}"]`
  );

  await requirementCard.getByLabel("Submission mode").selectOption("either");
  await requirementCard.getByRole("button", { name: "Save mode" }).click();
  await expect(
    requirementCard
      .getByRole("status")
      .getByText("Submission mode changed to Physical or digital.")
  ).toBeVisible();

  await requirementCard
    .getByRole("button", { name: "Record physical receipt" })
    .click();
  await expect(
    requirementCard
      .getByRole("status")
      .getByText("Physical receipt recorded. The requirement is now Approved.")
  ).toBeVisible();

  const holdForm = page.locator("form[action='?/createHold']");
  await holdForm.getByRole("button", { name: "Record formal hold" }).click();
  await expect(
    holdForm.getByText("Enter the date the hold starts.").first()
  ).toBeVisible();
  await expect(
    holdForm
      .getByText("Enter a hold reason with five characters or more.")
      .first()
  ).toBeVisible();

  await holdForm.getByLabel("Source").selectOption("company");
  await holdForm.getByLabel("Starts on").fill("2026-11-10");
  await holdForm
    .getByLabel("Reason")
    .fill("Company safety drill closed the host office.");
  await holdForm.getByRole("button", { name: "Record formal hold" }).click();
  await expect(
    page
      .getByRole("status")
      .getByText(
        "Company restriction hold recorded from Nov 10, 2026 until released. Attendance is blocked on those dates."
      )
  ).toBeVisible();

  await page.getByRole("button", { name: "Release hold" }).click();
  const releaseDialog = page.getByRole("alertdialog");
  await expect(releaseDialog).toBeVisible();
  await releaseDialog.getByRole("button", { name: "Release hold" }).click();
  await expect(
    releaseDialog
      .getByText("Enter a release reason with five characters or more.")
      .first()
  ).toBeVisible();
  await releaseDialog
    .getByLabel("Release reason")
    .fill("Safety drill finished.");
  await releaseDialog.getByRole("button", { name: "Release hold" }).click();
  await expect(releaseDialog).toBeHidden();
  await expect(
    page
      .getByRole("status")
      .getByText(
        /Released the Company restriction hold that started on Nov 10, 2026/u
      )
      .first()
  ).toBeVisible();

  await page.getByLabel("Denial reason").fill("no");
  await page.getByRole("button", { name: "Deny overtime" }).click();
  await expect(
    page
      .getByText("Enter a denial reason with five characters or more.")
      .first()
  ).toBeVisible();
  await page.getByRole("button", { name: "Approve overtime" }).click();
  await expect(
    page
      .getByRole("status")
      .getByText(/Approved the overtime letter covering from Nov 3, 2026/u)
  ).toBeVisible();
});

test("adviser validates and reviews the weekly report queue and publishes a named endorsement template", async ({
  page,
}) => {
  test.setTimeout(180_000);

  const fixture = await seedPhase6AdviserFixture(e2eDatabaseUrl());

  await signInAsAdviser(page);
  await gotoSettled(page, "/adviser/war");
  await expect(
    page.getByRole("heading", { name: "Weekly report queue" })
  ).toBeVisible();

  const firstRow = page.locator(
    `[data-report-id="${fixture.firstReportSlug}"]`
  );

  const secondRow = page.locator(
    `[data-report-id="${fixture.secondReportSlug}"]`
  );

  await expect(firstRow).toBeVisible();
  await expect(secondRow).toBeVisible();

  await firstRow.getByLabel("Printed total minutes (optional)").fill("999");
  await firstRow.getByRole("button", { name: "Record week" }).click();
  await expect(
    firstRow.getByText(/printed total does not match/iu)
  ).toBeVisible();

  await page.getByRole("button", { name: "Return selected" }).click();
  await expect(
    page.getByText("Select at least one weekly report to review.").first()
  ).toBeVisible();

  await page.locator(`#select-${fixture.secondReportSlug}`).click();
  await page
    .getByLabel("Reason (optional, required for return)")
    .fill("Return for correction.");
  await page.getByRole("button", { name: "Return selected" }).click();
  await expect(
    page.getByText(
      "Reviewed 1 weekly report: 0 recorded and 1 returned for correction."
    )
  ).toBeVisible();
  await expect(secondRow).toHaveCount(0);

  await firstRow.getByRole("button", { name: "Reopen week" }).click();
  const reopenDialog = page.getByRole("alertdialog");
  await reopenDialog.getByLabel("Reopen reason").fill("no");
  await reopenDialog.getByRole("button", { name: "Reopen week" }).click();
  await expect(
    reopenDialog
      .getByText("Enter a reopen reason with five characters or more.")
      .first()
  ).toBeVisible();
  await reopenDialog
    .getByLabel("Reopen reason")
    .fill("Student needs to correct the signed copy.");
  await reopenDialog.getByRole("button", { name: "Reopen week" }).click();
  await expect(reopenDialog).toBeHidden();
  await expect(
    page
      .getByText(`Reopened the weekly report for ${fixture.studentName}`)
      .first()
  ).toBeVisible();
  await expect(firstRow).toHaveCount(0);

  await gotoSettled(
    page,
    `/adviser/placements/${encodeURIComponent(fixture.placementSlug)}`
  );
  await expect(page.getByText(/^Credit above target:/u)).toBeVisible();
  await expect(page.getByText(/^Progress: 0%/u)).toBeVisible();
  await gotoSettled(page, "/adviser/templates");
  await expect(
    page.getByRole("heading", { name: "School forms" })
  ).toBeVisible();

  await page.getByRole("button", { name: "Publish template" }).click();
  await expect(
    page.getByText("Enter the instructions with 10 characters or more.").first()
  ).toBeVisible();

  await page
    .getByLabel("Instructions")
    .fill("Use this named letter for the selected section course.");
  await page.getByLabel("Form").selectOption("endorsement_letter");
  await page.getByLabel("Endorsement variant").selectOption("named");
  await page.getByLabel("PDF file").setInputFiles({
    buffer: pdfBytes,
    mimeType: "application/pdf",
    name: "named-endorsement-letter.pdf",
  });
  await expect(
    page.getByText(/Named endorsement letter · version \d+/u).first()
  ).toBeVisible();

  const downloadLink = page
    .locator(
      'a[href="/adviser/templates/file/endorsement_letter?variant=named"]'
    )
    .first();

  await expect(downloadLink).toHaveAttribute(
    "href",
    "/adviser/templates/file/endorsement_letter?variant=named"
  );

  const response = await page.request.get(
    `${baseURL}/adviser/templates/file/endorsement_letter?variant=named`,
    { maxRedirects: 0 }
  );

  expect(response.status()).toBe(303);
  expect(response.headers()["location"]).toContain("/files/");

  const invalidVariant = await page.request.get(
    `${baseURL}/adviser/templates/file/endorsement_letter?variant=unknown`,
    { maxRedirects: 0 }
  );

  expect(invalidVariant.status()).toBe(404);
});

test("company representative sees only authorized internal placement summary columns", async ({
  page,
}) => {
  test.setTimeout(180_000);

  const fixture = await seedPhase6AdviserFixture(e2eDatabaseUrl(), {
    includeExternal: true,
  });

  await signInWithMfa(page, {
    email: fixture.representative.email,
    home: "/company-representative",
    password: fixture.representative.password,
    role: "company_representative",
  });
  await gotoSettled(page, "/company-representative/placements");

  await expect(
    page.getByRole("heading", { name: "Hosted students" })
  ).toBeVisible();

  const row = page
    .getByRole("row")
    .filter({ hasText: fixture.studentName })
    .first();

  await expect(row).toBeVisible();
  await expect(row).toContainText("Work Records Intern");
  await expect(row).toContainText("Nov 30, 2026");
  await expect(row).toContainText("20 h");
  await expect(row).toContainText("0 min");
  await expect(row).toContainText("Active");
  await expect(page.locator("body")).not.toContainText(fixture.studentEmail);
  await expect(page.locator("body")).not.toContainText(
    "Hidden External Position"
  );
  await expect(page.locator("body")).not.toContainText("Pending overtime");
});

test("representative cannot open adviser placement routes", async ({
  page,
}) => {
  test.setTimeout(180_000);

  const fixture = await seedPhase6AdviserFixture(e2eDatabaseUrl());

  await signInWithMfa(page, {
    email: fixture.representative.email,
    home: "/company-representative",
    password: fixture.representative.password,
    role: "company_representative",
  });
  const response = await page.goto(`${baseURL}/adviser/placements`);
  expect(response?.status()).toBe(403);
  await expect(page.getByText("Forbidden")).toBeVisible();
});

test("adviser reviews an individual time record and maps return validation errors", async ({
  page,
}) => {
  test.setTimeout(180_000);

  const fixture = await seedPhase6AdviserFixture(e2eDatabaseUrl());

  await signInAsAdviser(page);
  await gotoSettled(
    page,
    `/adviser/placements/${encodeURIComponent(fixture.placementSlug)}`
  );

  const actionUrl = `${page.url()}?/reviewTimeRecord`;
  const { origin } = new URL(page.url());

  const headers = {
    accept: "application/json",
    "content-type": "application/x-www-form-urlencoded",
    origin,
    "x-sveltekit-action": "true",
  };

  const shortReturn = await page.request.post(actionUrl, {
    data: new URLSearchParams({
      decision: "return",
      reason: "no",
      slug: fixture.timeRecordSlug,
    }).toString(),
    headers,
  });

  expect(shortReturn.status()).toBe(400);
  expect(await shortReturn.text()).toContain(
    "Enter a return reason with five characters or more."
  );

  const approved = await page.request.post(actionUrl, {
    data: new URLSearchParams({
      decision: "approve",
      slug: fixture.timeRecordSlug,
    }).toString(),
    headers,
  });

  expect(approved.status()).toBe(200);
  const approvedBody: unknown = await approved.json();
  expect(JSON.stringify(approvedBody)).toContain("Approved the time record");

  const db = createPrismaClient({ DATABASE_URL: e2eDatabaseUrl() });

  try {
    const record = await db.orm.public.TimeRecord.where({
      slug: fixture.timeRecordSlug,
    }).firstOrThrow();

    expect(record.status).toBe("approved");
  } finally {
    await db.close();
  }
});
