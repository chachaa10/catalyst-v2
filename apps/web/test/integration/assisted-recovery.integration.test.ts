import { createAuth } from "@catalyst-v2/auth";
import {
  issueRecovery,
  replaceRecoveryPassword,
} from "@catalyst-v2/core/identity";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const cookiePairs = (headers: Headers) =>
  headers
    .getSetCookie()
    .map((value) => value.split(";")[0] ?? "")
    .filter((pair) => pair !== "" && !pair.endsWith("="));

const cookieHeader = (headers: Headers) =>
  new Headers({ cookie: cookiePairs(headers).join("; ") });

describe("assisted recovery", () => {
  afterAll(closeTestDatabase);

  it("revokes active sessions after recovery and excludes the Admin from assisted recovery", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const email = "revoked.adviser@example.test";
      const initialPassword = "Initial!Password1";
      const messages: { text: string }[] = [];

      const auth = createAuth(
        {
          BETTER_AUTH_URL: "https://catalyst.example.test",
          BETTER_AUTH_SECRET: "recovery-testing-only-323235679020001333",
          sendEmail: async (message) => {
            messages.push({ text: message.text });

            await Promise.resolve();
          },
        },
        db
      );

      await auth.api.signUpEmail({
        body: { email, name: "Adviser Recovery", password: initialPassword },
      });
      await db.user.update({
        where: { email },
        data: {
          status: "active",
          emailVerified: true,
          twoFactorEnabled: true,
          role: "adviser",
          institutionId: BigInt(institutionId),
        },
      });

      const challenge = await auth.api.signInEmail({
        asResponse: true,
        body: { email, password: initialPassword },
      });

      const challengeHeaders = cookieHeader(challenge.headers);

      const sent = await auth.api.sendTwoFactorOTP({
        headers: challengeHeaders,
      });

      const code = messages.at(-1)?.text.match(/\b\d{6}\b/u)?.[0] ?? "";

      const wrongOtp = await auth.api
        .verifyTwoFactorOTP({
          body: { code: code === "000000" ? "111111" : "000000" },
          headers: challengeHeaders,
        })
        .catch(() => null);

      const verified = await auth.api.verifyTwoFactorOTP({
        body: { code },
        headers: challengeHeaders,
        returnHeaders: true,
      });

      const activeSessionHeaders = cookieHeader(verified.headers);

      const initialSession = await auth.api.getSession({
        headers: activeSessionHeaders,
      });

      const adminRecovery = await run(
        issueRecovery({ actor, email: "ada-admin@test.local" })
      );

      const first = await run(issueRecovery({ actor, email }));
      const second = await run(issueRecovery({ actor, email }));

      const replacement = "Permanent!Recovery2";

      const oldReplaced = await run(
        replaceRecoveryPassword({
          temporaryPassword: first?.temporaryPassword ?? "",
          password: replacement,
        })
      );

      const newReplaced = await run(
        replaceRecoveryPassword({
          temporaryPassword: second?.temporaryPassword ?? "",
          password: replacement,
        })
      );

      const sessionAfterRecovery = await auth.api.getSession({
        headers: activeSessionHeaders,
      });

      const afterRecovery = await auth.api.signInEmail({
        asResponse: true,
        body: { email, password: replacement },
      });

      const afterRecoveryBody: unknown = await afterRecovery.json();

      expect({
        activeSessionCookie: afterRecovery.headers
          .getSetCookie()
          .some(
            (entry) =>
              entry.startsWith("session_token=") && !entry.includes("Max-Age=0")
          ),
        adminRecovery,
        afterRecoveryBody,
        afterRecoveryOk: afterRecovery.ok,
        codeLength: code.length,
        differentTemporaryPasswords:
          first?.temporaryPassword !== second?.temporaryPassword,
        initialSessionEmail: initialSession?.user.email,
        newReplaced,
        oldReplaced,
        sentStatus: sent.status,
        sessionAfterRecovery,
        temporaryPasswordLength: second?.temporaryPassword.length,
        wrongOtp,
      }).toStrictEqual({
        activeSessionCookie: false,
        adminRecovery: null,
        afterRecoveryBody: {
          twoFactorMethods: ["otp"],
          twoFactorRedirect: true,
        },
        afterRecoveryOk: true,
        codeLength: 6,
        differentTemporaryPasswords: true,
        initialSessionEmail: email,
        newReplaced: true,
        oldReplaced: false,
        sentStatus: true,
        sessionAfterRecovery: null,
        temporaryPasswordLength: 24,
        wrongOtp: null,
      });
    });
  });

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

      const recoveredUser = await db.user.findUniqueOrThrow({
        where: { email },
      });

      const recoveryJobs = await db.job.findMany({
        where: {
          jobType: "email_notification",
          subjectId: recoveredUser.id,
          subjectType: "assisted_recovery",
        },
      });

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

      const signedIn = await auth.api.signInEmail({
        body: { email, password },
      });

      expect({
        jobs: recoveryJobs.map((job) => ({
          attempts: job.attempts,
          jobType: job.jobType,
          payload: job.payload,
          status: job.status,
          subjectId: job.subjectId,
          subjectType: job.subjectType,
        })),
        recovery,
        signedInEmail: signedIn.user.email,
      }).toStrictEqual({
        jobs: [
          {
            attempts: 0,
            jobType: "email_notification",
            payload: {
              category: "recovery",
              link: "/reset-password?assisted=1",
              recipientEmail: email,
              subject: "Replace your temporary Catalyst password",
              temporaryPassword,
              text: `Your school started account recovery. Open /reset-password?assisted=1 and enter this temporary password within 15 minutes:\n\n${temporaryPassword}\n\nChoose a permanent password before signing in. If you did not request help, contact your school.`,
            },
            status: "pending",
            subjectId: recoveredUser.id,
            subjectType: "assisted_recovery",
          },
        ],
        recovery: { email, temporaryPassword },
        signedInEmail: email,
      });
    });
  });
});
