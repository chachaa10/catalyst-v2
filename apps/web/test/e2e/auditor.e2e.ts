/**
 * The Company Auditor workspace on the seeded review request.
 * The auditor claims the open request and records one decision. Company
 * registration and representative authority stay separate requests. The two
 * checks have one owner each, and the server refuses repeat, stale, and other
 * role writes.
 */
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";
import type { Browser } from "@playwright/test";

import {
  adminCredentials,
  baseURL,
  e2eDatabaseUrl,
  guardE2eDatabase,
} from "./env";
import { fixtures } from "./fixtures";
import { expectHeading } from "./journeys";
import { actAs, auditorEmail } from "./session";

const detailPath = (id: string) => `/auditor/queue/${id}`;
const detailReadPath = (id: string) => `${detailPath(id)}/detail`;
const actionPath = (id: string, name: string) => `${detailPath(id)}?/${name}`;

/** Read one value from the e2e database. The guard refuses another database. */
const query = (sql: string): string =>
  execFileSync(
    "psql",
    [guardE2eDatabase(e2eDatabaseUrl()), "-A", "-t", "-c", sql],
    { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] }
  ).trim();

const auditCount = (id: string, action: string): number =>
  Number(
    query(
      `SELECT count(*) FROM audit_event WHERE action = '${action}' AND "targetId" = '${id}'`
    )
  );

const representativeCount = (companyId: string): number =>
  Number(
    query(
      `SELECT count(*) FROM recruitment_review_request WHERE "companyId" = '${companyId}' AND kind = 'representative_authority'`
    )
  );

/** Create a claimed copy for the no-JavaScript validation journey. */
const createClaimedValidationRequest = (): string => {
  const id = randomUUID().replaceAll("-", "");
  const submissionId = randomUUID().replaceAll("-", "");
  query(`
    INSERT INTO recruitment_review_request
      (id, code, kind, "companyId", "auditorId", "assignedAt", "updatedAt")
    SELECT '${id}', 'rr-e2e-validation-${id}', 'company_registration', c.id,
      u.id, now(), now()
    FROM company c CROSS JOIN "user" u
    WHERE c.slug = 'horizon-labs' AND u.email = '${auditorEmail}';
    INSERT INTO recruitment_submission
      (id, "requestId", revision, "submittedById", "companyName",
       "registrationNumber", status, "submittedAt")
    SELECT '${submissionId}', '${id}', 1, s."submittedById", s."companyName",
      s."registrationNumber", 'in_review', now()
    FROM recruitment_submission s
    JOIN recruitment_review_request r ON r.id = s."requestId"
    WHERE r.code = 'rr-seed-registration';
    INSERT INTO recruitment_evidence ("submissionId", "documentId")
    SELECT '${submissionId}', e."documentId"
    FROM recruitment_evidence e
    JOIN recruitment_submission s ON s.id = e."submissionId"
    JOIN recruitment_review_request r ON r.id = s."requestId"
    WHERE r.code = 'rr-seed-registration';
  `);
  return id;
};

const removeValidationRequest = (id: string): void => {
  query(`
    DELETE FROM recruitment_evidence
    WHERE "submissionId" IN (
      SELECT id FROM recruitment_submission WHERE "requestId" = '${id}'
    );
    DELETE FROM recruitment_submission WHERE "requestId" = '${id}';
    DELETE FROM recruitment_review_request WHERE id = '${id}';
  `);
};

/** A second browser context holds its own actor, cookies, and Query cache. */
const otherRole = async (browser: Browser) => {
  const context = await browser.newContext({ baseURL });
  const other = await context.newPage();
  await actAs(other, auditorEmail);
  return { context, other };
};

test.beforeEach(async ({ page }) => {
  await actAs(page, auditorEmail);
});

test.describe("the auditor workspace", () => {
  test("the dashboard shows the review queue", async ({ page }) => {
    await page.goto("/auditor");
    await expectHeading(page, "Company reviews");
  });

  test("the queue lists the open company registration request", async ({
    page,
  }) => {
    await page.goto("/auditor/queue");
    await expectHeading(page, "Review queue");

    await expect(page.getByText(fixtures().company.name).first()).toBeVisible();
    await expect(page.getByText(/Company registration/u).first()).toBeVisible();
  });

  test("the server keeps validation, stale, duplicate and other-role writes out", async ({
    page,
  }) => {
    const { company } = fixtures();
    const id = fixtures().review.requestId;
    await page.goto(detailPath(id));
    await expectHeading(page, "Review request");
    const assignment = await page
      .locator('form input[name="assignment"]')
      .first()
      .inputValue();
    const revision = query(
      `SELECT revision FROM recruitment_submission WHERE "requestId" = '${id}' ORDER BY revision DESC LIMIT 1`
    );

    const send = (values: Record<string, string>) =>
      page.request.post(actionPath(id, "decide"), {
        form: { assignment, requestId: id, ...values },
        headers: { origin: baseURL },
        maxRedirects: 0,
      });

    const short = await send({
      decision: "returned",
      expectedRevision: revision,
      reason: "short",
    });
    expect(short.status(), "a short reason is refused").toBe(400);
    expect(await short.text()).toContain(
      "Name the item to correct in 10 characters or more."
    );

    const missing = await send({
      decision: "approved",
      expectedRevision: "",
      reason: "",
    });
    expect(missing.status(), "a decision needs its copy").toBe(400);
    expect(await missing.text()).toContain(
      "Reload the request. The decision needs the copy that waits for a check."
    );

    await actAs(page, adminCredentials.email);
    const adminDecision = await page.request.post(actionPath(id, "decide"), {
      form: {
        assignment,
        decision: "returned",
        expectedRevision: revision,
        reason: "The Admin tries to decide this review.",
        requestId: id,
      },
      headers: { origin: baseURL },
      maxRedirects: 0,
    });
    expect(adminDecision.status(), "the Admin is refused").toBe(403);

    // No guarded write opened the other check or wrote a decision.
    expect(representativeCount(company.id)).toBe(0);
    expect(auditCount(id, "recruitment.decide")).toBe(0);
  });

  test("native forms keep server validation without JavaScript", async ({
    browser,
  }) => {
    const id = createClaimedValidationRequest();
    const context = await browser.newContext({
      baseURL,
      javaScriptEnabled: false,
    });
    const page = await context.newPage();
    try {
      await actAs(page, auditorEmail);
      await page.goto(detailPath(id));
      await expectHeading(page, "Review request", { hydrated: false });

      await page.getByLabel("Return for correction").fill("short");
      await page.getByRole("button", { name: "Return the request" }).click();
      await expectHeading(page, "Review request", { hydrated: false });
      const reason = page.getByLabel("Return for correction");
      await expect(reason).toHaveAccessibleDescription(
        "Name the item to correct in 10 characters or more."
      );
      await expect(reason).toHaveValue("short");
    } finally {
      await context.close();
      removeValidationRequest(id);
    }
  });

  test("the request is claimed, read, and approved", async ({
    browser,
    page,
  }) => {
    const id = fixtures().review.requestId;
    const reads: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path === detailReadPath(id)) {
        reads.push(path);
      }
    });

    await page.goto(detailPath(id));
    await expectHeading(page, "Review request");
    const assignment = await page
      .locator('form input[name="assignment"]')
      .first()
      .inputValue();
    await expect(page.getByText(fixtures().company.name).first()).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Download|Open the file/iu }).first()
    ).toBeVisible();

    const decisionPanel = page.getByRole("region", { name: "The decision" });
    await decisionPanel.evaluate((element) => element.scrollIntoView());
    await page.emulateMedia({ colorScheme: "light" });
    await expect(decisionPanel).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)"
    );
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(decisionPanel).toHaveCSS(
      "background-color",
      "rgb(21, 31, 46)"
    );
    await page.emulateMedia({ colorScheme: "light" });

    // The load owns the detail. No second read happens on mount.
    expect(reads).toEqual([]);

    // A second tab reads the open copy before the claim is written.
    const { context: otherContext, other } = await otherRole(browser);
    await other.goto(detailPath(id));
    await expectHeading(other, "Review request");
    const otherReads: string[] = [];
    other.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path === detailReadPath(id)) {
        otherReads.push(path);
      }
    });

    const release = Promise.withResolvers<undefined>();
    await page.route(
      (url) =>
        url.pathname === detailPath(id) && url.search.includes("?/claim"),
      async (route) => {
        await release.promise;
        await route.continue();
      },
      { times: 1 }
    );
    await page.getByRole("button", { name: "Claim the request" }).click();

    // The predicted owner shows before the action answers.
    await expect(page.getByText("Carmen Aquino").first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Claiming…" })
    ).toBeDisabled();
    expect(reads).toEqual([]);

    release.resolve(undefined);
    await expect(
      page.getByText("You hold the request. Only you can decide it now.")
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve" })).toBeVisible();
    expect(reads, "a changed claim reconciles from one refresh").toHaveLength(
      1
    );

    // The second tab names the copy another tab already claimed. The no-op
    // leaves its cache and the audit trail alone.
    const claimsBefore = auditCount(id, "recruitment.claim");
    await other.getByRole("button", { name: "Claim the request" }).click();
    await expect(
      other.getByText("The request already holds an auditor.")
    ).toBeVisible();
    expect(otherReads, "a no-op claim does not refetch").toEqual([]);
    expect(auditCount(id, "recruitment.claim")).toBe(claimsBefore);
    await otherContext.close();

    // A decision that names another copy leaves the stored copy alone.
    const stale = await page.request.post(actionPath(id, "decide"), {
      form: {
        assignment,
        decision: "approved",
        expectedRevision: "999",
        reason: "",
        requestId: id,
      },
      headers: { origin: baseURL },
      maxRedirects: 0,
    });
    expect(stale.status(), "a stale revision is refused").toBe(409);
    expect(await stale.text()).toContain(
      "The request holds another copy. Reload the request before you decide."
    );
    expect(auditCount(id, "recruitment.decide")).toBe(0);

    // A short reason fails on the client before a write.
    await page.getByLabel("Return for correction").fill("short");
    await page.getByRole("button", { name: "Return the request" }).click();
    await expect(
      page.getByText("Name the item to correct in 10 characters or more.")
    ).toBeVisible();
    expect(auditCount(id, "recruitment.decide")).toBe(0);

    const decisionsBefore = auditCount(id, "recruitment.decide");
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(
      page.getByText(
        "The request is approved. Recruitment still needs both checks to pass."
      )
    ).toBeVisible();
    expect(auditCount(id, "recruitment.decide")).toBe(decisionsBefore + 1);

    // The company check does not open the representative check.
    expect(representativeCount(fixtures().company.id)).toBe(0);

    // A repeat decision writes no second row and reports the stored outcome.
    const duplicate = await page.request.post(actionPath(id, "decide"), {
      form: {
        assignment,
        decision: "approved",
        expectedRevision: "1",
        reason: "",
        requestId: id,
      },
      headers: { origin: baseURL },
      maxRedirects: 0,
    });
    expect(duplicate.status(), "a repeat decision is a no-op").toBe(409);
    expect(await duplicate.text()).toContain(
      "This request holds a decision or another owner. Reload the request to read the check."
    );
    expect(auditCount(id, "recruitment.decide")).toBe(decisionsBefore + 1);

    await page.reload();
    await expectHeading(page, "Review request");
    await expect(page.getByRole("button", { name: "Approve" })).toBeHidden();
  });
});
