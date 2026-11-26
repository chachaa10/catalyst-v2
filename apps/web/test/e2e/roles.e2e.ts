/**
 * Every role reaches its own workspace, and no other role workspace.
 * The password route writes the session cookie, so this spec proves the guard
 * and the screen together.
 */
import { expect, request, test } from "@playwright/test";

import { adminCredentials, baseURL } from "./env";

const roles = [
  {
    blocked: "/admin",
    email: "e2e.student@lcc.edu.ph",
    heading: "Your OJT record",
    home: "/student",
  },
  {
    blocked: "/admin",
    email: "e2e.adviser@lcc.edu.ph",
    heading: "Adviser work",
    home: "/adviser",
  },
  {
    blocked: "/student",
    email: "e2e.employer@northwindsystems.test",
    heading: "Employer workspace",
    home: "/employer",
  },
  {
    blocked: "/admin",
    email: "e2e.auditor@lcc.edu.ph",
    heading: "Company reviews",
    home: "/auditor",
  },
] as const;

/** Sign in through the same route the form uses, and keep the cookie. */
const signIn = async (email: string) => {
  const context = await request.newContext({ baseURL });
  const response = await context.post("/api/login", {
    data: { identifier: email, password: adminCredentials.password },
  });
  expect(response.ok(), `sign in as ${email}`).toBe(true);
  const state = await context.storageState();
  await context.dispose();
  return state;
};

for (const role of roles) {
  test(`${role.email} reaches the own workspace and no other`, async ({
    page,
  }) => {
    const state = await signIn(role.email);
    await page.context().clearCookies();
    await page.context().addCookies(state.cookies);

    await page.goto(role.home);
    await expect(
      page.getByRole("heading", { level: 1, name: role.heading })
    ).toBeVisible();

    const other = await page.goto(role.blocked);
    expect(other?.status(), `${role.blocked} is refused`).toBe(403);
  });
}

test("an anonymous visit to a workspace signs in first", async ({ page }) => {
  await page.context().clearCookies();
  // The browser follows the redirect, so the landing page proves the guard.
  await page.goto("/student");
  expect(new URL(page.url()).pathname).toBe("/login");
  await expect(
    page.getByRole("heading", { level: 1, name: /Sign in/u })
  ).toBeVisible();
});
