/**
 * Focused HTTP boundary checks for retained endpoints.
 *
 * The role journeys cover page and form behavior. This spec covers the seams
 * that stay when a transport is retired: rate limits, authentication, role
 * checks, the Terms gate on retained HTTP reads, and the absence of a shared
 * cache for private responses.
 */
import { execFileSync } from "node:child_process";

import { expect, request, test } from "@playwright/test";
import type { APIRequestContext } from "@playwright/test";

import {
  adminCredentials,
  baseURL,
  e2eDatabaseUrl,
  guardE2eDatabase,
} from "./env";

/** The documented general API budget. One more GET crosses the window. */
const apiRequestBudget = 100;

/** One seeded account owns this API budget check, so no API test shares it. */
const budgetUserEmail = "e2e.auditor@lcc.edu.ph";

/** Run one statement against the guarded e2e database and return trimmed stdout. */
const sql = (statement: string): string =>
  execFileSync(
    "psql",
    [
      guardE2eDatabase(e2eDatabaseUrl()),
      "-v",
      "ON_ERROR_STOP=1",
      "-t",
      "-A",
      "-c",
      statement,
    ],
    { encoding: "utf-8", stdio: "pipe" }
  ).trim();

/** Sign in through the retained password endpoint and keep the session. */
const signIn = async (email: string): Promise<APIRequestContext> => {
  const context = await request.newContext({ baseURL });
  const response = await context.post("/api/login", {
    data: { identifier: email, password: adminCredentials.password },
  });
  expect(response.ok(), `sign in as ${email}: HTTP ${response.status()}`).toBe(
    true
  );
  return context;
};

const expectNoSharedCache = (
  headers: Record<string, string>,
  path: string
): void => {
  const control = headers["cache-control"] ?? "";
  expect(control, `${path} has no shared cache directive`).not.toMatch(
    /public|max-age|s-maxage|must-revalidate/u
  );
};

test("retained API reads carry the right rate limit budget", async ({
  playwright,
}) => {
  const guest = await playwright.request.newContext({ baseURL });

  const health = await guest.get("/api/neon/health");
  expect(health.status(), "the health probe stays available").toBe(200);
  expect(
    health.headers()["x-ratelimit-limit"],
    "general API budget on a retained read"
  ).toBe("100");
  expect(
    health.headers()["x-ratelimit-remaining"],
    "remaining is reported"
  ).toBeDefined();
  expectNoSharedCache(health.headers(), "/api/neon/health");

  const chat = await guest.post("/api/ai", { data: { prompt: "ignored" } });
  expect(chat.status(), "a body without messages is refused").toBe(400);
  expect(
    chat.headers()["x-ratelimit-limit"],
    "the chat route keeps its own budget"
  ).toBe("6");
  expectNoSharedCache(chat.headers(), "/api/ai");

  const disabled = await guest.get("/api/neon/storage");
  expect(disabled.status(), "private storage stays disabled").toBe(404);
  expectNoSharedCache(disabled.headers(), "/api/neon/storage");

  await guest.dispose();
});

test("an exhausted API budget returns a bounded 429 without a shared cache", async () => {
  const userId = sql(
    `SELECT "id" FROM "user" WHERE "email" = '${budgetUserEmail}'`
  );
  expect(userId, "the dedicated user is seeded").not.toBe("");

  const budgetKey = `api:user:${userId}`;
  const clearBudget = (): void => {
    sql(`DELETE FROM "rate_limit" WHERE "key" = '${budgetKey}'`);
  };

  clearBudget();
  let budgetUser: APIRequestContext | undefined;
  try {
    const client = await signIn(budgetUserEmail);
    budgetUser = client;
    const path = "/api/neon/health";
    const spendBudget = async (requestNumber: number): Promise<void> => {
      if (requestNumber > apiRequestBudget) {
        return;
      }
      const allowed = await client.get(path);
      expect(
        allowed.status(),
        `request ${requestNumber} stays within the budget`
      ).toBe(200);
      if (requestNumber === apiRequestBudget) {
        expect(
          allowed.headers()["x-ratelimit-remaining"],
          "the last allowed request reports an empty budget"
        ).toBe("0");
      }
      await spendBudget(requestNumber + 1);
    };

    await spendBudget(1);

    const exhausted = await budgetUser.get(path);
    expect(exhausted.status(), "one more request crosses the budget").toBe(429);
    expect(exhausted.headers()["x-ratelimit-limit"]).toBe("100");
    expect(exhausted.headers()["x-ratelimit-remaining"]).toBe("0");
    expect(
      Number(exhausted.headers()["retry-after"]),
      "Retry-After is a positive number of seconds"
    ).toBeGreaterThan(0);
    expectNoSharedCache(exhausted.headers(), path);
  } finally {
    await budgetUser?.dispose();
    clearBudget();
  }
});

test("retired transports no longer serve requests", async ({
  request: api,
}) => {
  const unavailable = await Promise.all(
    ["/rpc", "/rpc/api-reference"].map(async (route) => ({
      response: await api.get(route, { maxRedirects: 0 }),
      route,
    }))
  );
  for (const { response, route } of unavailable) {
    expect(response.status(), route).toBe(404);
  }
  const verifier = await api.post("/api/neon/auth", {
    data: {},
    maxRedirects: 0,
  });
  expect(verifier.status(), "the Neon Auth verifier is unavailable").toBe(404);
});

test("private byte routes need a session with the right role", async ({
  playwright,
}) => {
  const path = "/student/files/any-document";

  const guest = await playwright.request.newContext({ baseURL });
  const anonymous = await guest.get(path);
  expect([401, 403], "a guest cannot open a private file").toContain(
    anonymous.status()
  );
  await guest.dispose();

  const employer = await signIn("e2e.employer@northwindsystems.test");
  const wrongRole = await employer.get(path);
  expect(wrongRole.status(), "another role cannot open a student file").toBe(
    403
  );
  expectNoSharedCache(wrongRole.headers(), path);
  await employer.dispose();
});

test("the Terms gate still guards a retained HTTP read", async () => {
  // The seed has no Terms version. Add a pending one for this run only.
  sql(`
    INSERT INTO "terms_version" ("version", "body", "publishedAt", "effectiveAt", "needsAcceptance")
    VALUES ('e2e-pending-terms', 'Pending terms for the boundary check', now(), now(), true)
    ON CONFLICT ("version") DO NOTHING
  `);

  try {
    const pending = await signIn("e2e.ana@lcc.edu.ph");

    const workspace = await pending.get("/student/files/any-document", {
      maxRedirects: 0,
    });
    expect(workspace.status(), "pending Terms stop the byte route").toBe(303);
    expect(workspace.headers()["location"]).toBe("/terms-and-conditions");

    const action = await pending.post("/student/journal?/save", {
      form: {},
      headers: {
        accept: "application/json",
        origin: baseURL,
        "x-sveltekit-action": "true",
      },
      maxRedirects: 0,
    });
    expect(await action.json()).toMatchObject({
      location: "/terms-and-conditions",
      status: 303,
      type: "redirect",
    });

    const api = await pending.get("/api/neon/health");
    expect(api.status(), "the API boundary serves no workspace record").toBe(
      200
    );

    await pending.dispose();
  } finally {
    sql(`DELETE FROM "terms_version" WHERE "version" = 'e2e-pending-terms'`);
  }
});

test("retained writes report an outcome without a cached response", async ({
  playwright,
}) => {
  const guest = await playwright.request.newContext({ baseURL });

  const badLogin = await guest.post("/api/login", { data: {} });
  expect(badLogin.status(), "a bad sign-in body is refused").toBe(400);
  expectNoSharedCache(badLogin.headers(), "/api/login");

  const resend = await guest.post("/api/resend-verification", { data: {} });
  expect(resend.status(), "verification stays neutral").toBe(200);
  expect(await resend.text()).toContain("If the account needs verification");
  expectNoSharedCache(resend.headers(), "/api/resend-verification");

  await guest.dispose();
});
