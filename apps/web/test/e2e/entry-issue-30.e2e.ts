/**
 * Issue 30: the public entry names the portal, the school, and both account
 * flows. A signed-in visit goes to the role Home. The page stays usable on a
 * phone, from the keyboard, at WCAG AA contrast, and after a session ends.
 */
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { adminCredentials } from "./env";

const entryHeading = "Find an internship. Host a student.";
const studentEmail = "e2e.student@lcc.edu.ph";

const clearSession = async (page: Page) => {
  await page.context().clearCookies();
};

/** Sign in through the password route. The page request shares cookies. */
const signInAs = async (page: Page, email: string): Promise<void> => {
  const response = await page.request.post("/api/login", {
    data: { identifier: email, password: adminCredentials.password },
  });
  expect(response.ok(), `sign in as ${email}`).toBe(true);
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

test.describe("the public entry page", () => {
  test("a guest sees both account paths and the OJT steps without images", async ({
    page,
  }) => {
    await clearSession(page);
    await page.goto("/");

    await expect(
      page.getByRole("heading", { level: 1, name: entryHeading })
    ).toBeVisible();
    await expect(page.locator("img, svg, video, canvas")).toHaveCount(0);
    await expect(
      page.getByText("La Concepcion College", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "For students" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "For employers" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Get adviser clearance" })
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Policies" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Sign in", exact: true })
    ).toHaveAttribute("href", "/login");
    await expect(
      page.getByRole("link", { name: "Create employer account", exact: true })
    ).toHaveAttribute("href", "/login?mode=signup");

    // The public diagnostics are gone.
    await expect(page.getByText("API Status")).toHaveCount(0);
    await expect(page.getByText("Connected", { exact: true })).toHaveCount(0);
  });

  test("the sign-in entry opens the current sign-in flow", async ({ page }) => {
    await clearSession(page);
    await page.goto("/");
    await page.getByRole("link", { name: "Sign in", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/login");

    expect(new URL(page.url()).pathname).toBe("/login");
    await expect(
      page.getByRole("heading", { level: 1, name: /Sign in/u })
    ).toBeVisible();
    await expect(page.getByLabel("Email or Student Number")).toBeVisible();
  });

  test("the employer entry opens the employer account form", async ({
    page,
  }) => {
    await clearSession(page);
    await page.goto("/");
    await page
      .getByRole("link", { name: "Create employer account", exact: true })
      .click();
    await page.waitForURL(
      (url) =>
        url.pathname === "/login" && url.searchParams.get("mode") === "signup"
    );

    expect(new URL(page.url()).pathname).toBe("/login");
    expect(new URL(page.url()).searchParams.get("mode")).toBe("signup");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /Create an Employer account/iu,
      })
    ).toBeVisible();
    await expect(page.getByLabel("Company name")).toBeVisible();
  });

  test("a signed-in visit goes to the role Home", async ({ page }) => {
    await clearSession(page);
    await signInAs(page, studentEmail);

    await page.goto("/");

    expect(new URL(page.url()).pathname).toBe("/student");
    await expect(
      page.getByRole("heading", { level: 1, name: "Your OJT record" })
    ).toBeVisible();
  });

  test("an empty sign-in stays on the form and names both missing fields", async ({
    page,
  }) => {
    await clearSession(page);
    await page.goto("/login");

    await page.getByRole("button", { name: "Sign in", exact: true }).click();

    expect(new URL(page.url()).pathname).toBe("/login");
    await expect(
      page.getByText("Enter your email or student number.").first()
    ).toBeVisible();
    await expect(page.getByText("Enter your password.").first()).toBeVisible();
  });

  test("an invalid employer sign-up keeps the entered values on the form", async ({
    page,
  }) => {
    await clearSession(page);
    await page.goto("/login?mode=signup");

    await page.getByLabel("Company name").fill("Acme Corporation");
    await page.getByLabel("Contact person").fill("Maria Santos");
    await page.getByLabel("Work email").fill("not-an-email");
    await page.getByLabel("Password", { exact: true }).fill("Qwert1234!");
    await page.getByLabel("Industry").fill("Information technology");
    await page.getByLabel("Office address").fill("1 Main Street, Manila");
    await page.getByRole("button", { name: "Create company account" }).click();

    expect(new URL(page.url()).pathname).toBe("/login");
    expect(new URL(page.url()).searchParams.get("mode")).toBe("signup");
    await expect(page.getByText("Enter a valid work email.")).toBeVisible();
    await expect(page.getByLabel("Company name")).toHaveValue(
      "Acme Corporation"
    );
  });

  test("a native post to sign-in reports field errors without JavaScript", async ({
    baseURL,
    page,
  }) => {
    const response = await page.request.post("/login?/signIn", {
      form: { identifier: "", password: "" },
      headers: {
        accept: "text/html",
        origin: baseURL ?? "",
      },
    });

    expect(response.status()).toBe(400);
    const body = await response.text();
    expect(body).toContain("Enter your email or student number.");
    expect(body).toContain("Enter your password.");
  });

  test("a valid form action redirects to the role Home", async ({
    baseURL,
    page,
  }) => {
    await clearSession(page);
    const response = await page.request.post("/login?/signIn", {
      form: { identifier: studentEmail, password: adminCredentials.password },
      headers: {
        accept: "application/json",
        origin: baseURL ?? "",
        "x-sveltekit-action": "true",
      },
      maxRedirects: 0,
    });

    expect(response.ok()).toBe(true);
    expect(await response.json()).toMatchObject({
      location: "/dashboard",
      status: 303,
      type: "redirect",
    });

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/student$/u);
    await expect(
      page.getByRole("heading", { level: 1, name: "Your OJT record" })
    ).toBeVisible();
  });

  test("the entry page fits a phone and moves through both actions by keyboard", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await clearSession(page);
    await page.goto("/");

    const signInLink = page.getByRole("link", {
      name: "Sign in",
      exact: true,
    });
    const employerLink = page.getByRole("link", {
      name: "Create employer account",
      exact: true,
    });

    await expect(signInLink).toBeVisible();
    await expect(employerLink).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    const signInBox = await signInLink.boundingBox();
    const employerBox = await employerLink.boundingBox();
    expect(signInBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(employerBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await signInLink.focus();
    await expect(signInLink).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(employerLink).toBeFocused();

    const focus = await employerLink.evaluate((element) => {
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

  for (const theme of ["light", "dark"]) {
    test(`the entry text keeps WCAG AA contrast in ${theme} mode`, async ({
      page,
    }) => {
      await clearSession(page);
      await page.goto("/");
      // A colour transition would report a value between the two themes.
      await page.addStyleTag({
        content:
          "* { transition: none !important; animation: none !important; }",
      });
      await page.evaluate((enabled) => {
        document.documentElement.classList.toggle("dark", enabled);
      }, theme === "dark");

      const items = {
        heading: page.getByRole("heading", { level: 1, name: entryHeading }),
        lead: page.getByText(/Catalyst connects La Concepcion College/u),
        guide: page.getByRole("heading", { name: "How student OJT works" }),
        signIn: page.getByRole("link", { name: "Sign in", exact: true }),
        employer: page.getByRole("link", {
          name: "Create employer account",
          exact: true,
        }),
      };
      await Promise.all(
        Object.entries(items).map(async ([name, item]) => {
          expect(await contrastRatio(item), name).toBeGreaterThanOrEqual(4.5);
        })
      );
    });
  }

  test("an expired session returns the guest entry", async ({ page }) => {
    await clearSession(page);
    await signInAs(page, studentEmail);
    const cookies = await page.context().cookies();
    const sessionCookie = cookies.find((cookie) =>
      cookie.name.includes("session")
    );
    expect(sessionCookie, "the sign-in writes a session cookie").toBeDefined();
    if (!sessionCookie) {
      throw new Error("The sign-in did not write a session cookie.");
    }

    await page.context().clearCookies();
    await page
      .context()
      .addCookies([{ ...sessionCookie, value: "expired-session-token" }]);
    await page.goto("/");

    await expect(
      page.getByRole("heading", { level: 1, name: entryHeading })
    ).toBeVisible();
  });
});
