import { createAuth } from "@catalyst-v2/auth";
import {
  issueRecovery,
  replaceRecoveryPassword,
} from "@catalyst-v2/core/identity";
import { all } from "../orm-client";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

describe("representative assisted recovery", () => {
  afterAll(closeTestDatabase);

  it("lets Admin assist a Company Representative with a one-time recovery password", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const email = "representative@example.test";

      const auth = createAuth(
        {
          BETTER_AUTH_URL: "https://catalyst.example.test",
          BETTER_AUTH_SECRET: "recovery-testing-only-323235679020001334",
        },
        db
      );

      await auth.api.signUpEmail({
        body: { email, name: "Rep Test", password: "Original1!" },
      });
      await db.orm.public.User.where(all()).updateFirst({
        emailVerified: true,
        institutionId: BigInt(institutionId),
        role: "company_representative",
        status: "active",
      });

      const recovery = await run(issueRecovery({ actor, email }));
      expect(recovery?.email).toBe(email);

      const temporaryPassword = recovery?.temporaryPassword ?? "";
      const password = "Permanent!2";

      await expect(
        run(replaceRecoveryPassword({ temporaryPassword, password }))
      ).resolves.toBeTruthy();

      const signedIn = await auth.api.signInEmail({
        body: { email, password },
      });

      expect(signedIn.user.email).toBe(email);
    });
  });
});
