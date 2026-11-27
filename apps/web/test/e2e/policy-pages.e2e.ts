/**
 * The school document pages are public reading pages. A guest reads the
 * Privacy Notice and the Terms without an account. Each page offers the other
 * document and keeps a usable phone layout and a visible keyboard focus.
 */
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

const privacyLink = "Open the school’s Privacy Notice";
const contactLink = "Contact the school’s Data Protection Officer";

const clearSession = async (page: Page): Promise<void> => {
  await page.context().clearCookies();
};

/** The link target must be a working address, never an empty anchor. */
const expectUsableHref = async (link: Locator): Promise<void> => {
  const href = await link.getAttribute("href");
  expect(href, "the link has a target").toMatch(/^https:\/\//u);
};

test.describe("the school document pages", () => {
  test("a guest reads the privacy page and reaches the Terms", async ({
    page,
  }) => {
    await clearSession(page);
    await page.goto("/privacy");

    await expect(
      page.getByRole("heading", { level: 1, name: "Privacy and data rights" })
    ).toBeVisible();
    await expect(
      page.getByText(
        "You do not need a Catalyst account to read the Privacy Notice or ask about your data.",
        { exact: true }
      )
    ).toBeVisible();
    await expect(
      page.getByText("Read the Privacy Notice", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Ask about your data" })
    ).toBeVisible();

    // The school supplies each link. Without one, the page says so in words.
    const notice = page.getByRole("link", { name: privacyLink });
    const missingNotice = page.getByText(
      "The school did not add the Privacy Notice link to Catalyst. Ask the OJT office for a copy.",
      { exact: true }
    );
    expect(
      (await notice.count()) + (await missingNotice.count()),
      "one notice state shows"
    ).toBe(1);
    if ((await notice.count()) === 1) {
      await expectUsableHref(notice);
    }

    const contact = page.getByRole("link", { name: contactLink });
    const missingContact = page.getByText(
      "The school did not add its privacy contact to Catalyst. Ask the OJT office who to contact.",
      { exact: true }
    );
    expect(
      (await contact.count()) + (await missingContact.count()),
      "one contact state shows"
    ).toBe(1);
    if ((await contact.count()) === 1) {
      await expectUsableHref(contact);
    }

    await page
      .getByRole("link", { name: "Read the Terms and Conditions" })
      .click();
    await page.waitForURL((url) => url.pathname === "/terms-and-conditions");
    await expect(
      page.getByRole("heading", { level: 1, name: "Terms and Conditions" })
    ).toBeVisible();
  });

  test("a guest reads the Terms and returns to privacy", async ({ page }) => {
    await clearSession(page);
    await page.goto("/terms-and-conditions");

    await expect(
      page.getByRole("heading", { level: 1, name: "Terms and Conditions" })
    ).toBeVisible();
    const version = page.getByText(/^Version /u);
    const missingTerms = page.getByText(
      "The school did not publish the Terms and Conditions in Catalyst. Ask the OJT office for the current text.",
      { exact: true }
    );
    expect(
      (await version.count()) + (await missingTerms.count()),
      "one Terms state shows"
    ).toBe(1);
    // A guest cannot accept the Terms.
    await expect(
      page.getByRole("button", { name: "I accept the Terms" })
    ).toHaveCount(0);

    await page
      .getByRole("link", { name: "Read the Privacy and data rights page" })
      .click();
    await page.waitForURL((url) => url.pathname === "/privacy");
    await expect(
      page.getByRole("heading", { level: 1, name: "Privacy and data rights" })
    ).toBeVisible();
  });

  for (const path of ["/privacy", "/terms-and-conditions"]) {
    test(`${path} fits a 320 pixel phone and keeps a visible focus`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 720 });
      await clearSession(page);
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      );
      expect(overflow).toBeLessThanOrEqual(1);

      const sibling = page.getByRole("navigation", {
        name: "School documents",
      });
      const link = sibling.getByRole("link");
      const box = await link.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

      await link.focus();
      await expect(link).toBeFocused();
      const focus = await link.evaluate((element) => {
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
    });
  }
});
