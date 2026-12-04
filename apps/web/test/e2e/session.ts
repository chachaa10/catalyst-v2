import { expect, request } from "@playwright/test";
import type { Page } from "@playwright/test";

import { adminCredentials, baseURL } from "./env";

export const signIn = async (email: string) => {
  const context = await request.newContext({ baseURL });

  const response = await context.post("/api/login", {
    data: { identifier: email, password: adminCredentials.password },
  });

  expect(response.ok(), `sign in as ${email}: HTTP ${response.status()}`).toBe(
    true
  );
  const state = await context.storageState();
  await context.dispose();

  return state;
};

const roleSessions = new Map<string, Awaited<ReturnType<typeof signIn>>>();

export const actAs = async (page: Page, email: string) => {
  let state = roleSessions.get(email);

  if (!state) {
    state = await signIn(email);
    roleSessions.set(email, state);
  }

  await page.context().clearCookies();
  await page.context().addCookies(state.cookies);

  return page.context();
};

export const studentEmail = "e2e.student@lcc.edu.ph";
export const adviserEmail = "e2e.adviser@lcc.edu.ph";
export const employerEmail = "e2e.employer@northwindsystems.test";
export const auditorEmail = "e2e.auditor@lcc.edu.ph";
export const anaEmail = "e2e.ana@lcc.edu.ph";
export const joseEmail = "e2e.jose@lcc.edu.ph";
