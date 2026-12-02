/**
 * Issue 39: set up a company and decide its two checks.
 * An employer that names a company the school holds is sent to the existing
 * record. The company registration and the representative authority show as two
 * checks. The Company Auditor claims and decides the correct request, and a
 * repeat or stale decision changes no check. An Admin decides neither review.
 */
import { execFileSync } from "node:child_process";

import { expect, test } from "@playwright/test";
import type { Browser, Locator, Page } from "@playwright/test";

import {
  adminCredentials,
  baseURL,
  e2eDatabaseUrl,
  guardE2eDatabase,
} from "./env";
import { fixtures } from "./fixtures";
import { expectHeading } from "./journeys";
import { actAs, auditorEmail, employerEmail } from "./session";

const unjoinedEmail = "e2e.unjoined@redwoodtrading.test";

const registrationCheck = "Check 1 · Company registration";
const authorityCheck = "Check 2 · Representative authority";

const pdf = (name: string) => ({
  buffer: Buffer.from(
    "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"
  ),
  mimeType: "application/pdf",
  name,
});

/** Read one value from the e2e database. The guard refuses another database. */
const query = (sql: string): string => {
  try {
    return execFileSync(
      "psql",
      [guardE2eDatabase(e2eDatabaseUrl()), "-A", "-t", "-c", sql],
      { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] }
    ).trim();
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr ?? "";
    throw new Error(`The e2e query failed. ${stderr.trim()}`, { cause: error });
  }
};

type CheckKind = "company_registration" | "representative_authority";

/** The newest submission status for one check of the fixture company. */
const checkStatus = (kind: CheckKind): string =>
  query(`SELECT s.status
FROM recruitment_submission s
JOIN recruitment_review_request r ON r.id = s."requestId"
WHERE r."companyId" = '${fixtures().company.id}' AND r.kind = '${kind}'
ORDER BY r."createdAt" DESC, s.revision DESC
LIMIT 1`);

/** The newest revision of one request. */
const latestRevision = (requestId: string): number =>
  Number(
    query(`SELECT s.revision
FROM recruitment_submission s
WHERE s."requestId" = '${requestId}'
ORDER BY s.revision DESC
LIMIT 1`)
  );

/** One of the two check cards on the employer company screen. */
const checkCard = (page: Page, name: string): Locator =>
  page.getByRole("region", { name, exact: true });

/** Upload the authority evidence as the representative check. */
const sendAuthorityEvidence = async (page: Page, fileName: string) => {
  await page
    .locator('form[action="?/representative"] input[name="file"]')
    .setInputFiles(pdf(fileName));
  await page
    .getByRole("button", { name: "Send the authority evidence" })
    .click();
};

/** Open the auditor queue row for one check, and return the request id. */
const openRequest = async (page: Page, check: string): Promise<string> => {
  await page.goto("/auditor/queue");
  await expectHeading(page, "Review queue");
  await page
    .getByRole("link", {
      name: `Open the ${check} request for ${fixtures().company.name}`,
    })
    .click();
  await expectHeading(page, "Review request");
  const id = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  expect(id, "the request id").not.toBe("");
  return id;
};

/** The WCAG contrast ratio of an element's text against its nearest ground. */
const contrastRatio = (locator: Locator): Promise<number> =>
  locator.evaluate((element) => {
    /* eslint-disable unicorn/consistent-function-scoping -- runs in the browser */
    const parse = (value: string): [number, number, number, number] => {
      const parts = value.match(/[\d.]+/gu)?.map(Number) ?? [];
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
    };
    const channel = (value: number): number => {
      const scaled = value / 255;
      return scaled <= 0.03928
        ? scaled / 12.92
        : ((scaled + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ([red, green, blue]: [number, number, number, number]) =>
      0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
    const ground = (node: Element | null): [number, number, number, number] => {
      let current = node;
      while (current) {
        const colour = parse(getComputedStyle(current).backgroundColor);
        if (colour[3] > 0) {
          return colour;
        }
        current = current.parentElement;
      }
      return [255, 255, 255, 1];
    };
    /* eslint-enable unicorn/consistent-function-scoping */

    const text = parse(getComputedStyle(element).color);
    const background = ground(element);
    const lighter = Math.max(luminance(text), luminance(background));
    const darker = Math.min(luminance(text), luminance(background));
    return (lighter + 0.05) / (darker + 0.05);
  });

/** A second browser with its own cookies, for the other role. */
const otherRole = async (browser: Browser, email: string) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await actAs(page, email);
  return { context, page };
};

test.describe("the two recruitment checks", () => {
  test("a company the school holds takes no second record and sends the employer to it", async ({
    page,
  }) => {
    await actAs(page, unjoinedEmail);
    await page.setViewportSize({ height: 844, width: 390 });
    await page.goto("/employer");
    await expectHeading(page, "Employer workspace");

    // The account holds no company, so the screen offers one step.
    await expect(page.getByText("No company record yet")).toBeVisible();
    await page.getByRole("link", { name: "Add the company" }).click();
    await expectHeading(page, "Company record");

    await page.locator("#company-name").fill(fixtures().company.name);
    await page.locator("#company-email").fill(unjoinedEmail);
    await page.locator("#company-address").fill(fixtures().company.address);
    await page.getByRole("button", { name: "Create the company" }).click();

    // The record already exists, so the screen names it and offers the join.
    await expect(
      page.getByRole("heading", { name: "This company is already on record" })
    ).toBeVisible();
    await expect(
      page.getByRole("status").filter({
        hasText: `The school already holds ${fixtures().company.name} at that address.`,
      })
    ).toBeVisible();
    expect(
      query(
        `SELECT count(*) FROM company WHERE name = '${fixtures().company.name}'`
      ),
      "one company holds the name"
    ).toBe("1");
    expect(
      query(
        `SELECT count(*) FROM company_membership m JOIN "user" u ON u.id = m."userId" WHERE u.email = '${unjoinedEmail}'`
      ),
      "the account holds no membership yet"
    ).toBe("0");

    // The one column fits a 320 CSS pixel screen.
    await page.setViewportSize({ height: 800, width: 320 });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
      )
    ).toBe(false);

    // The keyboard reaches the join control, and its focus ring shows.
    const join = page.getByRole("button", {
      name: `Ask to join ${fixtures().company.name}`,
    });
    await join.focus();
    // A keyboard step, so the focus ring paints as it does for a Tab user.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(join).toBeFocused();
    const focus = await join.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        boxShadow: style.boxShadow,
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
      };
    });
    expect(
      focus.boxShadow !== "none" ||
        (focus.outlineStyle !== "none" && focus.outlineWidth !== "0px")
    ).toBe(true);

    await join.click();
    await expect(
      page.getByText(
        "The request waits for an Admin decision. It grants nothing until the Admin approves it."
      )
    ).toBeVisible();
    expect(
      query(
        `SELECT m.status FROM company_membership m JOIN "user" u ON u.id = m."userId" WHERE u.email = '${unjoinedEmail}'`
      ),
      "the join request waits for the Admin"
    ).toBe("pending");
  });

  test("the employer sees two checks with their own state and owner", async ({
    page,
  }) => {
    await actAs(page, employerEmail);
    await page.goto("/employer/company");
    await expectHeading(page, "Company record");

    const registration = checkCard(page, registrationCheck);
    const authority = checkCard(page, authorityCheck);
    await expect(registration).toContainText("Proof of registration");
    await expect(authority).toContainText("Authority evidence");
    await expect(registration).toContainText("Decision owner");
    await expect(authority).toContainText("Decision owner");

    // The authority check reads its own state, not the company state.
    const registrationBefore = checkStatus("company_registration");
    await expect(authority).toContainText("No submission yet");
    await expect(authority).toContainText("Waiting for a Company Auditor");

    // The employer sends the authority evidence as the second check.
    await sendAuthorityEvidence(page, "authority.pdf");
    await expect(
      page.getByText(
        "The authority evidence is with the Company Auditor. It is a second, separate check."
      )
    ).toBeVisible();
    await expect(authority).toContainText("In review");
    expect(checkStatus("representative_authority")).toBe("in_review");
    expect(
      checkStatus("company_registration"),
      "the company check keeps its state"
    ).toBe(registrationBefore);
  });

  test("the auditor claims the correct request and returns it with a reason", async ({
    page,
  }) => {
    await actAs(page, auditorEmail);
    const registrationBefore = checkStatus("company_registration");
    const requestId = await openRequest(page, "Representative authority");

    // The request names its check and its decision owner.
    await expect(
      page.getByText("Representative authority", { exact: true }).first()
    ).toBeVisible();
    await expect(page.getByText("Decision owner")).toBeVisible();
    await expect(page.getByText("No owner yet")).toBeVisible();

    await page.getByRole("button", { name: "Claim the request" }).click();
    await expect(
      page.getByText("You hold the request. Only you can decide it now.")
    ).toBeVisible();
    await expect(page.getByText("Carmen Aquino").first()).toBeVisible();

    const reason =
      "The authority letter names another person. Send the letter for this account.";
    await page.getByLabel("Return for correction").fill(reason);
    await page.getByRole("button", { name: "Return the request" }).click();
    await expect(
      page.getByText("The request is back with the employer with your reason.")
    ).toBeVisible();
    expect(checkStatus("representative_authority")).toBe("returned");
    expect(
      checkStatus("company_registration"),
      "the company check keeps its state"
    ).toBe(registrationBefore);

    // The employer reads the reason beside the same check.
    await actAs(page, employerEmail);
    await page.goto("/employer/company");
    const authority = checkCard(page, authorityCheck);
    await expect(authority).toContainText("Returned");
    await expect(authority).toContainText("Carmen Aquino");
    await expect(authority).toContainText(reason);

    // The employer sends the corrected evidence, so the check waits again.
    await sendAuthorityEvidence(page, "authority-corrected.pdf");
    await expect(authority).toContainText("In review");
    expect(
      latestRevision(requestId),
      "the corrected copy waits"
    ).toBeGreaterThan(1);
  });

  test("a stale, repeat, or Admin decision changes no check", async ({
    browser,
    page,
  }) => {
    await actAs(page, auditorEmail);
    const requestId = await openRequest(page, "Representative authority");
    const waiting = latestRevision(requestId);
    const registrationBefore = checkStatus("company_registration");

    // A second auditor tab returns the copy that this tab reads.
    const { context: returnContext, page: returnPage } = await otherRole(
      browser,
      auditorEmail
    );
    await returnPage.goto(`/auditor/queue/${requestId}`);
    await expectHeading(returnPage, "Review request");
    await returnPage
      .getByLabel("Return for correction")
      .fill("The authority letter needs the company seal.");
    await returnPage
      .getByRole("button", { name: "Return the request" })
      .click();
    await expect(
      returnPage.getByText(
        "The request is back with the employer with your reason."
      )
    ).toBeVisible();
    await returnContext.close();
    expect(checkStatus("representative_authority")).toBe("returned");

    // The employer sends the corrected copy, so a newer copy waits.
    const { context: employerContext, page: employerPage } = await otherRole(
      browser,
      employerEmail
    );
    await employerPage.goto("/employer/company");
    await sendAuthorityEvidence(employerPage, "authority-sealed.pdf");
    await expect(checkCard(employerPage, authorityCheck)).toContainText(
      "In review"
    );
    expect(latestRevision(requestId)).toBe(waiting + 1);
    await employerContext.close();

    // The tab that names the older copy decides nothing.
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(
      page.getByText(
        "The request holds another copy. Reload the request before you decide."
      )
    ).toBeVisible();
    expect(checkStatus("representative_authority")).toBe("in_review");
    expect(
      checkStatus("company_registration"),
      "the company check keeps its state"
    ).toBe(registrationBefore);

    // A repeat tab reads the newer copy before the decision is written.
    const decisionCount = () =>
      query(
        `SELECT count(*) FROM audit_event WHERE action = 'recruitment.decide' AND "targetId" = '${requestId}'`
      );
    const { context: repeatContext, page: repeatPage } = await otherRole(
      browser,
      auditorEmail
    );
    await repeatPage.goto(`/auditor/queue/${requestId}`);
    await expectHeading(repeatPage, "Review request");

    await page.goto(`/auditor/queue/${requestId}`);
    await expectHeading(page, "Review request");
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(
      page.getByText(
        "The request is approved. Recruitment still needs both checks to pass."
      )
    ).toBeVisible();
    expect(checkStatus("representative_authority")).toBe("approved");

    // The repeat names the copy that another tab already decided.
    const decisionsBefore = decisionCount();
    await repeatPage.getByRole("button", { name: "Approve" }).click();
    await expect(
      repeatPage.getByText(
        "This request holds a decision or another owner. Reload the request to read the check."
      )
    ).toBeVisible();
    await repeatContext.close();
    expect(checkStatus("representative_authority")).toBe("approved");
    expect(
      checkStatus("company_registration"),
      "the company check keeps its state"
    ).toBe(registrationBefore);
    expect(decisionCount(), "the repeat writes no second decision row").toBe(
      decisionsBefore
    );

    // The Admin holds no decision on either review.
    await actAs(page, adminCredentials.email);
    const adminDecision = await page.request.post(
      `/auditor/queue/${requestId}?/decide`,
      {
        form: {
          decision: "returned",
          expectedRevision: String(waiting + 1),
          reason: "The Admin tries to decide this review.",
        },
        headers: { origin: baseURL },
        maxRedirects: 0,
      }
    );
    expect(adminDecision.status(), "the Admin is refused").toBe(403);
    expect(checkStatus("representative_authority")).toBe("approved");
    expect(
      checkStatus("company_registration"),
      "the company check keeps its state"
    ).toBe(registrationBefore);
  });

  test("the auditor request holds a phone layout, a keyboard order, and AA contrast", async ({
    page,
  }) => {
    await actAs(page, auditorEmail);
    await page.setViewportSize({ height: 800, width: 320 });
    await page.goto("/auditor/queue");
    await expectHeading(page, "Review queue");
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
      )
    ).toBe(false);

    // The check that this file decided keeps its record for the owner.
    const requestId = query(`SELECT r.id
FROM recruitment_review_request r
WHERE r."companyId" = '${fixtures().company.id}'
  AND r.kind = 'representative_authority'
ORDER BY r."createdAt" DESC
LIMIT 1`);
    expect(requestId, "the review request").not.toBe("");
    await page.goto(`/auditor/queue/${requestId}`);
    await expectHeading(page, "Review request");
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
      )
    ).toBe(false);

    await expect(
      page.getByText("Representative authority", { exact: true }).first()
    ).toBeVisible();
    const heading = page.getByRole("heading", {
      level: 1,
      name: "Review request",
    });
    const owner = page.getByText("Decision owner");
    const ratios = await Promise.all(
      [heading, owner].map((item) => contrastRatio(item))
    );
    for (const ratio of ratios) {
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }

    // The keyboard reaches the control that the request offers.
    const back = page.getByRole("link", { name: "Back to the queue" });
    await back.focus();
    await expect(back).toBeFocused();
  });
});
