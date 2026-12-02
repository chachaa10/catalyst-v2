/**
 * The school document pages are public reading pages. A guest reads the
 * Privacy Notice and the Terms without an account. Each page offers the other
 * document and keeps a usable phone layout and a visible keyboard focus.
 */
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

const contactLink = "Contact the school’s Data Protection Officer";

const clearSession = async (page: Page): Promise<void> => {
  await page.context().clearCookies();
};

/** The link target must be a working address, never an empty anchor. */
const expectUsableHref = async (link: Locator): Promise<void> => {
  const href = await link.getAttribute("href");
  expect(href, "the link has a target").toMatch(/^https:\/\//u);
};

/** The WCAG contrast ratio of an element's text against its nearest ground. */
const contrastRatio = (locator: Locator): Promise<number> =>
  locator.evaluate((element) => {
    // eslint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser
    const parse = (value: string): [number, number, number, number] => {
      const parts = value.match(/[\d.]+/gu)?.map(Number) ?? [];
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
    };
    // eslint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser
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

    const text = parse(getComputedStyle(element).color);
    const background = ground(element);
    const lighter = Math.max(luminance(text), luminance(background));
    const darker = Math.min(luminance(text), luminance(background));
    return (lighter + 0.05) / (darker + 0.05);
  });

test.describe("the school document pages", () => {
  test("guest Terms submissions redirect to sign-in with or without enhancement", async ({
    baseURL,
    playwright,
  }) => {
    const guest = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: { origin: baseURL ?? "" },
    });
    // The shared request context carries the seeded session. Drop it so this
    // checks the guest path, not an already accepted admin.
    await guest.clearCookies();
    const native = await guest.post("/terms-and-conditions?/accept", {
      form: { version: "unused" },
      headers: { accept: "text/html" },
      maxRedirects: 0,
    });
    expect(native.status()).toBe(303);
    expect(native.headers()["location"]).toBe("/login");

    const enhanced = await guest.post("/terms-and-conditions?/accept", {
      form: { version: "unused" },
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      maxRedirects: 0,
    });
    expect(enhanced.ok()).toBe(true);
    expect(await enhanced.json()).toMatchObject({
      location: "/login",
      status: 303,
      type: "redirect",
    });
    await guest.dispose();
  });

  test("an empty Terms acceptance stays on the Terms page", async ({
    baseURL,
    page,
  }) => {
    const response = await page.request.post("/terms-and-conditions?/accept", {
      form: { version: "" },
      headers: {
        accept: "application/json",
        origin: baseURL ?? "",
        "x-sveltekit-action": "true",
      },
      maxRedirects: 0,
    });

    expect(response.status()).toBe(400);
    const body = await response.text();
    const result = JSON.parse(body) as {
      location?: string;
      type?: string;
    };
    expect(result.type).toBe("failure");
    expect(result.location).toBe("/terms-and-conditions");
    expect(body).toContain("Reload this page and read the current Terms.");
  });

  test("a guest reads the privacy page and reaches the Terms", async ({
    page,
  }) => {
    await clearSession(page);
    await page.goto("/privacy");

    await expect(
      page.getByRole("heading", { level: 1, name: "Privacy Notice" })
    ).toBeVisible();
    await expect(page.locator(".doc-links .doc-rail-title")).toBeVisible();
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: /Who is responsible for your data/u,
      })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: /Your rights/u })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: /How to contact us/u })
    ).toBeVisible();

    const notice = page.getByRole("link", {
      name: "Read the signed copy",
    });
    const missingNotice = page.getByText(/did not add a signed copy/u);
    expect(
      (await notice.count()) + (await missingNotice.count()),
      "one notice state shows"
    ).toBe(1);
    if ((await notice.count()) === 1) {
      await expectUsableHref(notice);
    }

    const contact = page.getByRole("link", { name: contactLink });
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
    await expect(
      page.getByRole("heading", { level: 2, name: /Student responsibilities/u })
    ).toBeVisible();
    const version = page.getByText(/^Version /u);
    const missingTerms = page.getByText(
      /Ask the OJT office for the signed copy\.$/u
    );
    expect(
      (await version.count()) + (await missingTerms.count()),
      "one Terms state shows"
    ).toBeGreaterThanOrEqual(1);
    // A guest cannot accept the Terms.
    await expect(
      page.getByRole("button", { name: "I accept the Terms" })
    ).toHaveCount(0);

    await page.getByRole("link", { name: "Read the Privacy Notice" }).click();
    await page.waitForURL((url) => url.pathname === "/privacy");
    await expect(
      page.getByRole("heading", { level: 1, name: "Privacy Notice" })
    ).toBeVisible();
  });

  test("the contents marks the last section after a jump", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await clearSession(page);
    await page.goto("/privacy");

    const last = page.locator(".doc-links .doc-toc-link").last();
    await last.click();
    await expect(last).toHaveAttribute("aria-current", "true");
  });

  for (const theme of ["light", "dark"]) {
    test(`the document text keeps WCAG AA contrast in ${theme} mode`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await clearSession(page);
      await page.goto("/privacy");
      await page.addStyleTag({
        content:
          "* { transition: none !important; animation: none !important; }",
      });
      await page.evaluate((enabled) => {
        document.documentElement.classList.toggle("dark", enabled);
      }, theme === "dark");

      const items = {
        title: page.getByRole("heading", { level: 1 }),
        lead: page.getByText(/This Notice explains/u),
        version: page.getByText(/^Version /u).first(),
        tocHeading: page.locator(".doc-links .doc-rail-title"),
        section: page.getByRole("heading", {
          name: /Who is responsible for your data/u,
        }),
        paragraph: page.getByText(/personal information controller/u),
      };
      await Promise.all(
        Object.entries(items).map(async ([name, item]) => {
          expect(await contrastRatio(item), name).toBeGreaterThanOrEqual(4.5);
        })
      );
    });
  }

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

      const link = page
        .getByRole("link", {
          name: /Read the (?<document>Terms and Conditions|Privacy Notice)/u,
        })
        .first();
      const box = await link.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

      // Open the disclosure without a pointer press, so the focus ring keeps
      // its keyboard-visible state for the check below.
      await page.evaluate(() => {
        const details = document.querySelector("details.doc-disclosure");
        if (details instanceof HTMLDetailsElement) {
          details.open = true;
        }
      });
      const contents = page
        .locator(".doc-disclosure .doc-toc")
        .getByRole("link")
        .first();
      const contentsBox = await contents.boundingBox();
      expect(contentsBox?.height ?? 0).toBeGreaterThanOrEqual(44);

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
