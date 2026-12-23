import { createAuth } from "@catalyst-v2/auth";
import {
  issueRecovery,
  replaceRecoveryPassword,
} from "@catalyst-v2/core/identity";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

describe("assisted recovery", () => {
  afterAll(closeTestDatabase);

  it("requires permanent replacement and consumes a school recovery password once", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const email = "adviser@example.test";

      const auth = createAuth(
        {
          BETTER_AUTH_URL: "https://catalyst.example.test",
          BETTER_AUTH_SECRET: "recovery-testing-only-323235679020001333",
        },
        db
      );

      await auth.api.signUpEmail({
        body: { email, name: "Adviser Test", password: "Original1!" },
      });
      await db.user.update({
        where: { email },
        data: {
          status: "active",
          emailVerified: true,
          role: "adviser",
          institutionId: BigInt(institutionId),
        },
      });
      const recovery = await run(issueRecovery({ actor, email }));
      const temporaryPassword = recovery?.temporaryPassword ?? "";
      const password = "Permanent!2";
      await expect(
        auth.api.signInEmail({ body: { email, password: temporaryPassword } })
      ).rejects.toBeDefined();
      await expect(
        run(
          replaceRecoveryPassword({
            temporaryPassword,
            password: temporaryPassword,
          })
        )
      ).resolves.toBeFalsy();
      await expect(
        run(replaceRecoveryPassword({ temporaryPassword, password }))
      ).resolves.toBeTruthy();
      await expect(
        run(
          replaceRecoveryPassword({ temporaryPassword, password: "Another!3" })
        )
      ).resolves.toBeFalsy();
      await expect(
        auth.api.signInEmail({ body: { email, password } })
      ).resolves.toMatchObject({ user: { email } });
    });
  });
});
