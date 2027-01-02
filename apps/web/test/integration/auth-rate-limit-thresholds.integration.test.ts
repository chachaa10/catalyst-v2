import { createAuth } from "@catalyst-v2/auth";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, withTestDatabase } from "./harness";

const config = {
  BETTER_AUTH_SECRET: "test-case-only-4a8be22a01e946e895855f4c3d9687ab",
  BETTER_AUTH_URL: "https://catalyst.example.test",
};

const account = {
  email: "rate-limit@example.test",
  password: "First!Password1",
};

describe("authentication rate limit thresholds", () => {
  afterAll(closeTestDatabase);

  it("blocks an account after five failed password attempts", async () => {
    await withTestDatabase(async ({ db }) => {
      const auth = createAuth(config, db);

      await auth.api.signUpEmail({
        body: { ...account, name: "Rate Limit Test" },
      });

      const attempts = [];

      for (let attempt = 0; attempt < 5; attempt += 1) {
        attempts.push(
          auth.api.signInEmail({
            body: { email: account.email, password: "Wrong!Password1" },
          })
        );
      }

      const results = await Promise.allSettled(attempts);

      expect(
        results.every((result) => result.status === "rejected")
      ).toBeTruthy();

      await expect(
        auth.api.signInEmail({
          body: { email: account.email, password: account.password },
        })
      ).rejects.toMatchObject({
        body: {
          message: "Too many sign-in attempts. Wait a moment and try again.",
        },
      });
    });
  });

  it("limits password reset emails per address", async () => {
    await withTestDatabase(async ({ db }) => {
      const auth = createAuth(
        {
          ...config,
          renderEmail: ({ url }) => ({
            html: url,
            subject: "Reset",
            text: url,
          }),
          sendEmail: async () => {
            await Promise.resolve();
          },
        },
        db
      );

      await auth.api.signUpEmail({
        body: { ...account, name: "Reset Limit Test" },
      });
      await auth.api.requestPasswordReset({
        body: { email: account.email, redirectTo: "/reset-password" },
      });

      await expect(
        auth.api.requestPasswordReset({
          body: { email: account.email, redirectTo: "/reset-password" },
        })
      ).rejects.toMatchObject({
        body: {
          message: "Too many email requests. Wait a moment and try again.",
        },
      });
    });
  });
});
