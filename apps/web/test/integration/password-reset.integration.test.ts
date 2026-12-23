import { createAuth } from "@catalyst-v2/auth";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, withTestDatabase } from "./harness";

const config = {
  BETTER_AUTH_SECRET: "test-case-only-4a8be22a01e946e895855f4c3d9687ab",
  BETTER_AUTH_URL: "https://catalyst.example.test",
};

const account = { email: "recovery@example.test", password: "First!Password1" };

const sessionHeaders = (headers: Headers) =>
  new Headers({
    cookie: headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; "),
  });

describe("password recovery", () => {
  afterAll(closeTestDatabase);

  it("rejects a wrong current password and revokes every device after a reset", async () => {
    await withTestDatabase(async ({ db }) => {
      const auth = createAuth(config, db);

      const signup = await auth.api.signUpEmail({
        body: { ...account, name: "Recovery Test" },
        returnHeaders: true,
      });

      const login = await auth.api.signInEmail({
        body: account,
        returnHeaders: true,
      });

      const first = sessionHeaders(signup.headers);
      const second = sessionHeaders(login.headers);

      const sessions = async () =>
        await Promise.all(
          [first, second].map(
            async (headers) => await auth.api.getSession({ headers })
          )
        );

      await expect(
        auth.api.changePassword({
          headers: first,
          body: {
            currentPassword: "Wrong!Password1",
            newPassword: "Next!Password2",
          },
        })
      ).rejects.toBeDefined();
      const before = await sessions();
      expect(before.every(Boolean)).toBeTruthy();

      let token = "";

      const recovery = createAuth(
        {
          ...config,
          renderEmail: ({ url }) => {
            token = new URL(url).pathname.split("/").at(-1) ?? "";

            return { subject: "Recovery", text: url, html: url };
          },
          sendEmail: async () => {
            await Promise.resolve();
          },
        },
        db
      );

      await recovery.api.requestPasswordReset({
        body: { email: account.email, redirectTo: "/reset-password" },
      });
      await recovery.api.resetPassword({
        body: { token, newPassword: "Next!Password2" },
      });

      await expect(sessions()).resolves.toStrictEqual([null, null]);
    });
  });
});
