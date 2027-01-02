import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { gotoSettled, signInWithMfa } from "./admin.fixture";
import {
  AUTH_ROLE_ADMIN,
  AUTH_ROLE_USERS,
  seedAuthRolesFixture,
} from "./auth-roles.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { expect, test } from "./rate-limit.fixture";

test.beforeAll(async () => {
  await seedAuthRolesFixture(guardE2eDatabase(e2eDatabaseUrl()));
});

const allUsers = [AUTH_ROLE_ADMIN, ...AUTH_ROLE_USERS];
const [student] = AUTH_ROLE_USERS;

if (student === undefined) {
  throw new Error("AUTH_ROLE_USERS must contain a student user at index 0");
}

const signInAs = async (
  page: Page,
  user: { email: string; password: string; home: string; role: string }
) => {
  if (
    user.role !== "admin" &&
    user.role !== "adviser" &&
    user.role !== "auditor" &&
    user.role !== "company_representative" &&
    user.role !== "student"
  ) {
    throw new Error(`Unsupported e2e role: ${user.role}`);
  }

  await signInWithMfa(page, { ...user, role: user.role });
};

for (const user of allUsers) {
  test(`${user.role} sign-in lands on ${user.home} and root redirects there`, async ({
    page,
  }) => {
    await signInAs(page, user);

    expect(new URL(page.url()).pathname).toBe(user.home);
    await page.setViewportSize({ width: 320, height: 720 });
    await expect
      .poll(
        async () =>
          await page.evaluate(() => {
            const scroller = document.querySelector(
              "[data-slot='layout-scroll']"
            );

            return Math.max(
              document.documentElement.scrollWidth,
              scroller?.scrollWidth ?? 0
            );
          })
      )
      .toBe(320);
    await page.setViewportSize({ width: 1280, height: 800 });

    if (user.role === "admin") {
      await expect(
        page.getByRole("heading", { name: "Overview", exact: true })
      ).toBeVisible();
    } else if (user.role === "student") {
      await expect(
        page.getByRole("heading", {
          name: new RegExp(
            `^Good (morning|afternoon|evening), ${user.givenName}$`,
            "u"
          ),
        })
      ).toBeVisible();
      await expect(page.getByText(user.email, { exact: true })).toBeVisible();
    } else {
      await expect(
        page.getByRole("heading", {
          name: `Welcome, ${user.name}`,
          exact: true,
        })
      ).toBeVisible();
      await expect(page.getByText(user.email, { exact: true })).toBeVisible();
    }

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForURL(`**${user.home}`);
    expect(new URL(page.url()).pathname).toBe(user.home);
  });

  test(`${user.role} is forbidden from every other role home`, async ({
    browser,
  }) => {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    await signInAs(page, user);

    const others = allUsers.filter((other) => other.role !== user.role);
    await Promise.all(
      others.map(async (other) => {
        const response = await context.request.get(other.home, {
          maxRedirects: 0,
        });

        expect(response.status(), `${user.role} GET ${other.home}`).toBe(403);
        expect(await response.text()).toBe("Forbidden");
        expect(response.headers()["location"]).toBeUndefined();
      })
    );

    await context.close();
  });
}

test("anonymous requests redirect to login", async ({ request }) => {
  const paths = allUsers.map((user) => user.home);

  await Promise.all(
    paths.map(async (path) => {
      const response = await request.get(path, { maxRedirects: 0 });

      expect([301, 302, 303, 307, 308], `anonymous GET ${path}`).toContain(
        response.status()
      );
      expect(response.headers()["location"] ?? "").toMatch(
        /^\/login(?:\?.*)?$/u
      );
    })
  );
});

test("anonymous root serves the public landing page", async ({ page }) => {
  const response = await page.goto("/", { waitUntil: "domcontentloaded" });

  expect(response?.status()).toBe(200);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /School-verified\s+internships\./u,
    })
  ).toBeVisible();
  await expect(
    page.locator(".landing-hero").getByRole("link", {
      name: "Sign in to Catalyst",
      exact: true,
    })
  ).toHaveAttribute("href", /\/login$/u);
  await expect(
    page.locator(".landing-hero-body").getByRole("link", {
      name: "Create a company account",
      exact: true,
    })
  ).toHaveAttribute("href", /\/sign-up\/company-representative$/u);
});

test("non-admin student is denied nested admin GET and POST", async ({
  browser,
}) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await signInAs(page, student);

  await Promise.all(
    [
      "/admin/students",
      "/admin/students/new",
      "/admin/students/any-student",
    ].map(async (path) => {
      const response = await context.request.get(path, { maxRedirects: 0 });

      expect(response.status(), `student GET ${path}`).toBe(403);
      expect(await response.text()).toBe("Forbidden");
    })
  );

  const nestedPost = await context.request.post("/admin/students/new", {
    form: {},
    headers: { origin: baseURL },
    maxRedirects: 0,
  });

  expect(nestedPost.status(), "student POST /admin/students/new").toBe(403);
  expect(await nestedPost.text()).toBe("Forbidden");

  const studentEditPost = await context.request.post(
    "/admin/students/any-student",
    {
      form: {
        source: "Self-supplied source",
        reason: "Attempt direct protected update",
        surname: "Changed",
      },
      headers: { origin: baseURL },
      maxRedirects: 0,
    }
  );

  expect(studentEditPost.status(), "student POST /admin/students/[id]").toBe(
    403
  );
  expect(await studentEditPost.text()).toBe("Forbidden");

  await context.close();
});

test("logout POST revokes the session", async ({ browser }) => {
  const user = student;
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await signInAs(page, user);

  const logout = await context.request.post("/logout", {
    form: {},
    headers: { accept: "text/html", origin: baseURL },
    maxRedirects: 0,
  });

  expect([301, 302, 303, 307, 308], "POST /logout").toContain(logout.status());
  expect(logout.headers()["location"] ?? "").toContain("/login");

  const afterLogout = await context.request.get(user.home, {
    maxRedirects: 0,
  });

  expect(
    [301, 302, 303, 307, 308],
    `revoked session GET ${user.home}`
  ).toContain(afterLogout.status());
  expect(afterLogout.headers()["location"] ?? "").toContain("/login");

  await page.goto(user.home, { waitUntil: "domcontentloaded" });
  await page.waitForURL("**/login");
  await expect(
    page.getByRole("heading", { name: "Sign in", exact: true })
  ).toBeVisible();

  await context.close();
});

test("blank login shows the credential prompt", async ({ page }) => {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(
    page.getByText("Enter a valid email address.", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("Enter your password.", { exact: true })
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login$/u);
});

test("wrong credentials show no spurious field errors", async ({ page }) => {
  const user = student;

  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("RoleWrong1234!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(
    page.getByText("The email or password is not correct.", { exact: true })
  ).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(
    user.email
  );
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
  await expect(page).toHaveURL(/\/login$/u);
  await expect(
    page.getByText("Enter a valid email address.", { exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByText("Enter your email address.", { exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByText("Enter your password.", { exact: true })
  ).toHaveCount(0);
});

test("forgot password validation rejects blank and malformed email", async ({
  page,
}) => {
  await page.goto("/forgot-password", { waitUntil: "domcontentloaded" });
  await page
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();

  await expect(
    page.getByText("Enter a valid email address.", { exact: true })
  ).toBeVisible();

  await page.getByLabel("Email", { exact: true }).fill("not-an-email");
  await page
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();

  await expect(
    page.getByText("Enter a valid email address.", { exact: true })
  ).toBeVisible();
  await expect(page).toHaveURL(/\/forgot-password$/u);
  await expect(page.getByText(/on its way/u)).toHaveCount(0);
});

test("employer registration validation reports every blank field", async ({
  page,
}) => {
  await page.goto("/sign-up/company-representative", {
    waitUntil: "domcontentloaded",
  });
  await page
    .getByRole("button", { name: "Create company account", exact: true })
    .click();

  await expect(
    page.getByText("Enter the company name.", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("Enter the contact person name.", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("Enter a valid work email address.", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText(
      "Use at least 8 characters with one number and one symbol.",
      {
        exact: true,
      }
    )
  ).toBeVisible();
  await expect(
    page.getByText("Enter the company industry.", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("Enter the office address, including city.", {
      exact: true,
    })
  ).toBeVisible();
  await expect(
    page.getByText("Accept the Terms and Conditions to continue.", {
      exact: true,
    })
  ).toBeVisible();
  await expect(page).toHaveURL(/\/sign-up\/company-representative$/u);
});

test("reset password without a link asks for a new link", async ({ page }) => {
  await page.goto("/reset-password", { waitUntil: "domcontentloaded" });

  await expect(
    page.getByText("This reset link is invalid or expired.", {
      exact: true,
    })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Reset link unavailable", exact: true })
  ).toBeVisible();
  await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Request a new link", exact: true })
  ).toHaveAttribute("href", "/forgot-password");

  await page.goto("/reset-password?token=bogus-token", {
    waitUntil: "domcontentloaded",
  });
  await page.getByLabel("New password", { exact: true }).fill("RoleReset1234!");
  await page
    .getByLabel("Repeat new password", { exact: true })
    .fill("RoleReset1234!");
  await page
    .getByRole("button", { name: "Update password", exact: true })
    .click();

  await expect(
    page.getByText("This reset link is invalid or expired.", {
      exact: true,
    })
  ).toBeVisible();
});

test("login keeps labelled keyboard controls visible at 320px and 200% CSS zoom", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await gotoSettled(page, "/login");
  const email = page.getByLabel("Email", { exact: true });
  const password = page.getByLabel("Password", { exact: true });
  await expect(email).toBeVisible();
  const recovery = page.getByRole("link", { name: "Forgot password?" });
  await email.focus();
  await page.keyboard.press("Tab");
  await expect(recovery).toBeFocused();
  await expect(recovery).toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(password).toBeFocused();
  await expect(password).toBeInViewport();
  await page.keyboard.press("Shift+Tab");
  await expect(recovery).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(email).toBeFocused();
  await expect
    .poll(
      async () =>
        await page.evaluate(() => document.documentElement.scrollWidth)
    )
    .toBe(320);

  const scan = await new AxeBuilder({ page })
    .withRules(["color-contrast", "label", "button-name", "link-name"])
    .analyze();

  expect(
    scan.violations.flatMap((rule) =>
      rule.nodes.map((node) => [rule.id, node.target, node.failureSummary])
    )
  ).toStrictEqual([]);
  await page.setViewportSize({ width: 640, height: 900 });
  await page.addStyleTag({ content: "html { zoom: 200% }" });
  await expect(email).toBeInViewport();
  await expect(password).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(640);
});
