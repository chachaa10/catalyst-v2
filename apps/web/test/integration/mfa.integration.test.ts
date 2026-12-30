import {
  createAuth,
  MFA_ENROLLMENT_HEADER,
  mfaEnrollmentToken,
} from "@catalyst-v2/auth";
import type { Database } from "@catalyst-v2/db";
import { all } from "../orm-client";
import type { APIError } from "better-auth/api";
import { hashPassword } from "better-auth/crypto";
import { Result, Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, withTestDatabase } from "./harness";

const config = {
  BETTER_AUTH_SECRET: "mfa-testing-only-4a8be22a01e946e895855f4c3d9687ab",
  BETTER_AUTH_URL: "https://catalyst.example.test",
};

const account = {
  admin: { email: "admin.mfa@example.test", password: "Admin!Password1" },
  student: { email: "student.mfa@example.test", password: "Student!Password1" },
};

interface SessionView {
  session: { token: string };
  user: { email: string };
}

interface ResolvedMatch {
  status?: boolean;
  user?: { email?: string; twoFactorEnabled?: boolean };
}

interface RejectedMatch {
  body: { code: string };
}

interface TotpEnrollment {
  backupCodes: readonly string[];
  method: string;
  totpURI: string;
}

const seedCredentialUser = async (
  db: Database,
  input: {
    email: string;
    name: string;
    password: string;
    role:
      | "admin"
      | "adviser"
      | "auditor"
      | "company_representative"
      | "student";
  }
) => {
  const institution = await db.orm.public.Institution.upsert({
    create: { name: "MFA Test School", slug: "mfa-test" },
    update: {},
    conflictOn: ["slug"],
  });

  const user = await db.orm.public.User.create({
    email: input.email,
    emailVerified: true,
    givenName: "MFA",
    institutionId: institution.id,
    name: input.name,
    role: input.role,
    slug: `mfa-${input.role}`,
    status: "active",
    surname: "Test",
  });

  await db.orm.public.Account.create({
    accountId: String(user.id),
    password: await hashPassword(input.password),
    providerId: "credential",
    userId: user.id,
  });

  return user;
};

const cookiePairs = (headers: Headers) =>
  headers
    .getSetCookie()
    .map((value) => value.split(";")[0] ?? "")
    .filter((pair) => pair !== "" && !pair.endsWith("="));

const cookieHeader = (headers: Headers) =>
  new Headers({ cookie: cookiePairs(headers).join("; ") });

const apiErrorCodeSchema = Schema.Struct({
  body: Schema.Struct({ code: Schema.String }),
});

const errorCodeOf = (error: APIError) => {
  const decoded = Schema.decodeUnknownResult(apiErrorCodeSchema)(error);

  return Result.isSuccess(decoded) ? decoded.success.body.code : null;
};

const expectRejected = async <A>(promise: Promise<A>) => {
  await expect(promise).rejects.toBeDefined();
};

const expectRejectedWith = async <A>(
  promise: Promise<A>,
  expected: RejectedMatch
) => {
  await expect(promise).rejects.toMatchObject(expected);
};

const expectResolved = async <A>(promise: Promise<A>) => {
  await expect(promise).resolves.toBeDefined();
};

const expectResolvedWith = async <A>(
  promise: Promise<A>,
  expected: ResolvedMatch
) => {
  await expect(promise).resolves.toMatchObject(expected);
};

const expectResolvedNull = async <A>(promise: Promise<A>) => {
  await expect(promise).resolves.toBeNull();
};

const expectSessionEmail = (session: SessionView | null, email: string) => {
  expect(session?.user.email).toBe(email);
};

const expectTokenPresent = (token: string) => {
  expect(token).not.toBe("");
};

const expectStoredTwoFactorEnabled = async (db: Database, email: string) => {
  const stored = await db.orm.public.User.where(all()).firstOrThrow();

  expect(stored.twoFactorEnabled).toBeTruthy();
};

const expectMessageCount = (
  messages: readonly { subject: string; text: string }[],
  count: number
) => {
  expect(messages).toHaveLength(count);
};

const expectTwoFactorCookie = (headers: Headers) => {
  expect(cookiePairs(headers).join("; ")).toContain("two_factor");
};

const expectTotpSetup = (enabled: TotpEnrollment) => {
  expect(enabled.method).toBe("totp");
  expect(enabled.backupCodes).toHaveLength(10);

  const secret = totpSecret(enabled.totpURI);
  expect(secret.length).toBeGreaterThan(10);

  return secret;
};

const expectReplacementBackupCodes = (
  replacement: { backupCodes: readonly string[] },
  previous: readonly string[]
) => {
  expect(replacement.backupCodes).toHaveLength(10);
  expect(replacement.backupCodes).not.toStrictEqual(previous);
};

const decodeBase32 = (input: string) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;

  for (const character of input.replace(/[=]+$/u, "").toUpperCase()) {
    const value = alphabet.indexOf(character);

    if (value === -1) {
      continue;
    }

    buffer = buffer * 32 + value;
    bits += 5;

    if (bits >= 8) {
      bits -= 8;
      bytes.push(Math.floor(buffer / 2 ** bits) % 256);
      buffer %= 2 ** bits;
    }
  }

  return new TextDecoder().decode(new Uint8Array(bytes));
};

const totpSecret = (totpURI: string) => {
  const url = new URL(totpURI);

  return decodeBase32(url.searchParams.get("secret") ?? "");
};

const nonAdminRoles = [
  "adviser",
  "auditor",
  "company_representative",
  "student",
] as const;

describe("mandatory multi-factor authentication", () => {
  afterAll(closeTestDatabase);

  it("allows Admin TOTP enrollment when the default method is omitted", async () => {
    await withTestDatabase(async ({ db }) => {
      await seedCredentialUser(db, {
        ...account.admin,
        name: "Default Method Admin",
        role: "admin",
      });

      const auth = createAuth(config, db);

      const login = await auth.api.signInEmail({
        body: account.admin,
        headers: new Headers({
          [MFA_ENROLLMENT_HEADER]: mfaEnrollmentToken(
            config.BETTER_AUTH_SECRET
          ),
        }),
        returnHeaders: true,
      });

      const enabled = await auth.api.enableTwoFactor({
        body: { password: account.admin.password },
        headers: cookieHeader(login.headers),
      });

      expect(enabled.method).toBe("totp");
    });
  });

  it.each(nonAdminRoles.map((role) => ({ role })))(
    "requires email OTP from first sign-in for $role",
    async ({ role }) => {
      await withTestDatabase(async ({ db }) => {
        const messages: { subject: string; text: string; to: string }[] = [];

        const auth = createAuth(
          {
            ...config,
            sendEmail: async (message) => {
              messages.push({
                subject: message.subject,
                text: message.text,
                to: message.to,
              });

              await Promise.resolve();
            },
          },
          db
        );

        const credentials = {
          email: `${role}.roles.mfa@example.test`,
          password: `${role.charAt(0).toUpperCase()}${role.slice(1)}!Password1`,
        };

        await seedCredentialUser(db, {
          ...credentials,
          name: `${role} MFA`,
          role,
        });

        const first = await auth.api.signInEmail({
          asResponse: true,
          body: credentials,
        });

        const firstBody: unknown = await first.json();

        const activeSessionCookie = first.headers
          .getSetCookie()
          .some(
            (entry) =>
              entry.startsWith("session_token=") && !entry.includes("Max-Age=0")
          );

        const challenge = cookieHeader(first.headers);

        const totpErrorCode = await auth.api
          .verifyTOTP({ body: { code: "000000" }, headers: challenge })
          .catch(errorCodeOf);

        const backupErrorCode = await auth.api
          .verifyBackupCode({
            body: { code: "AAAAAAAAAA" },
            headers: challenge,
          })
          .catch(errorCodeOf);

        const sent = await auth.api.sendTwoFactorOTP({ headers: challenge });

        const code = messages.at(-1)?.text.match(/\b\d{6}\b/u)?.[0] ?? "";

        const wrongOtpCode = await auth.api
          .verifyTwoFactorOTP({
            body: { code: code === "000000" ? "111111" : "000000" },
            headers: challenge,
          })
          .catch(errorCodeOf);

        const verified = await auth.api.verifyTwoFactorOTP({
          body: { code },
          headers: challenge,
          returnHeaders: true,
        });

        const session = cookieHeader(verified.headers);

        const sessionView = await auth.api.getSession({ headers: session });

        const generateErrorCode = await auth.api
          .generateBackupCodes({
            body: { password: credentials.password },
            headers: session,
          })
          .catch(errorCodeOf);

        const enableErrorCode = await auth.api
          .enableTwoFactor({
            body: { method: "totp", password: credentials.password },
            headers: session,
          })
          .catch(errorCodeOf);

        const disableErrorCode = await auth.api
          .disableTwoFactor({
            body: { password: credentials.password },
            headers: session,
          })
          .catch(errorCodeOf);

        const stored = await db.orm.public.User.where({
          email: credentials.email,
        }).firstOrThrow();

        expect({
          activeSessionCookie,
          body: firstBody,
          codeLength: code.length,
          disabled: disableErrorCode,
          enableErrorCode,
          generateErrorCode,
          ok: first.ok,
          recipient: messages.at(-1)?.to,
          sentStatus: sent.status,
          sessionEmail: sessionView?.user.email,
          totpErrorCode,
          backupErrorCode,
          twoFactorEnabled: stored.twoFactorEnabled,
          wrongOtpCode,
        }).toStrictEqual({
          activeSessionCookie: false,
          body: { twoFactorMethods: ["otp"], twoFactorRedirect: true },
          codeLength: 6,
          disabled: "MFA_REQUIRED",
          enableErrorCode: "EMAIL_OTP_REQUIRED",
          generateErrorCode: "EMAIL_OTP_REQUIRED",
          ok: true,
          recipient: credentials.email,
          sentStatus: true,
          sessionEmail: credentials.email,
          totpErrorCode: "EMAIL_OTP_REQUIRED",
          backupErrorCode: "EMAIL_OTP_REQUIRED",
          twoFactorEnabled: true,
          wrongOtpCode: "INVALID_CODE",
        });
      });
    }
  );

  it("challenges a non-Admin with email OTP from first sign-in", async () => {
    await withTestDatabase(async ({ db }) => {
      await seedCredentialUser(db, {
        ...account.student,
        name: "Student MFA",
        role: "student",
      });

      const messages: { subject: string; text: string }[] = [];

      const auth = createAuth(
        {
          ...config,
          sendEmail: async (message) => {
            messages.push({ subject: message.subject, text: message.text });

            await Promise.resolve();
          },
        },
        db
      );

      const first = await auth.api.signInEmail({
        asResponse: true,
        body: account.student,
      });

      const firstBody: unknown = await first.json();

      const activeSessionCookie = first.headers
        .getSetCookie()
        .some(
          (entry) =>
            entry.startsWith("session_token=") && !entry.includes("Max-Age=0")
        );

      expect({
        activeSessionCookie,
        body: firstBody,
        ok: first.ok,
      }).toMatchObject({
        activeSessionCookie: false,
        body: {
          twoFactorMethods: ["otp"],
          twoFactorRedirect: true,
        },
        ok: true,
      });

      const challenge = cookieHeader(first.headers);

      await expectResolvedWith(
        auth.api.sendTwoFactorOTP({ headers: challenge }),
        { status: true }
      );

      const code = messages[0]?.text.match(/\b\d{6}\b/u)?.[0] ?? "";

      expect({
        codeLength: code.length,
        messageCount: messages.length,
      }).toStrictEqual({ codeLength: 6, messageCount: 1 });

      const wrongCode = code === "000000" ? "111111" : "000000";

      await expectRejected(
        auth.api.verifyTwoFactorOTP({
          body: { code: wrongCode },
          headers: challenge,
        })
      );

      const verified = await auth.api.verifyTwoFactorOTP({
        body: { code },
        headers: challenge,
        returnHeaders: true,
      });

      const session = cookieHeader(verified.headers);

      await expectResolvedWith(auth.api.getSession({ headers: session }), {
        user: { email: account.student.email, twoFactorEnabled: true },
      });

      await expectRejected(
        auth.api.disableTwoFactor({
          body: { password: account.student.password },
          headers: session,
        })
      );

      await expectStoredTwoFactorEnabled(db, account.student.email);

      await expectResolved(auth.api.sendTwoFactorOTP({ headers: session }));

      await expectRejected(
        auth.api.verifyTwoFactorOTP({
          body: { code: "000000" },
          headers: challenge,
        })
      );
    });
  });

  it("revokes an Admin session while authenticator setup is unverified", async () => {
    await withTestDatabase(async ({ db }) => {
      await seedCredentialUser(db, {
        ...account.admin,
        name: "Pending Enrollment Admin",
        role: "admin",
      });

      const auth = createAuth(config, db);

      const enrollmentHeaders = new Headers({
        [MFA_ENROLLMENT_HEADER]: mfaEnrollmentToken(config.BETTER_AUTH_SECRET),
      });

      const login = await auth.api.signInEmail({
        body: account.admin,
        headers: enrollmentHeaders,
        returnHeaders: true,
      });

      const pendingSession = cookieHeader(login.headers);

      const enabled = await auth.api.enableTwoFactor({
        body: { method: "totp", password: account.admin.password },
        headers: pendingSession,
      });

      if (enabled.method !== "totp") {
        throw new Error("Admin enrollment did not return TOTP setup.");
      }

      const setupToken = "b".repeat(64);

      await db.orm.public.Verification.create({
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        identifier: `catalyst-mfa-setup:${setupToken}`,
        value: "encrypted-setup-payload",
      });

      await expectResolvedWith(
        auth.api.getSession({ headers: pendingSession }),
        {
          user: { email: account.admin.email, twoFactorEnabled: false },
        }
      );

      await db.orm.public.Verification.where({
        identifier: `catalyst-mfa-setup:${setupToken}`,
      }).deleteAll();

      await expectResolvedNull(
        auth.api.getSession({ headers: pendingSession })
      );

      const stored = await db.orm.public.User.where({
        email: account.admin.email,
      }).firstOrThrow();

      await expect(
        db.orm.public.Session.where({ userId: stored.id })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total)
      ).resolves.toBe(0);
      expect(stored.twoFactorEnabled).toBeFalsy();

      const restart = await auth.api.signInEmail({
        body: account.admin,
        headers: enrollmentHeaders,
        returnHeaders: true,
      });

      const restartSession = cookieHeader(restart.headers);

      const restarted = await auth.api.enableTwoFactor({
        body: { method: "totp", password: account.admin.password },
        headers: restartSession,
      });

      if (restarted.method !== "totp") {
        throw new Error("Admin re-enrollment did not return TOTP setup.");
      }

      const generated = await auth.api.generateTOTP({
        body: { secret: totpSecret(restarted.totpURI) },
      });

      const verified = await auth.api.verifyTOTP({
        body: { code: generated.code },
        headers: restartSession,
        returnHeaders: true,
      });

      await expectStoredTwoFactorEnabled(db, account.admin.email);
      await expectResolvedWith(
        auth.api.getSession({ headers: cookieHeader(verified.headers) }),
        { user: { email: account.admin.email } }
      );
    });
  });

  it("revokes other sessions and requires fresh reauthentication for non-Admin accounts", async () => {
    await withTestDatabase(async ({ db }) => {
      const credentials = {
        email: "student.sessions@example.test",
        password: "Student!Session1",
      };

      await seedCredentialUser(db, {
        ...credentials,
        name: "Session Student",
        role: "student",
      });

      const messages: string[] = [];

      const auth = createAuth(
        {
          ...config,
          sendEmail: async (message) => {
            messages.push(message.text);

            await Promise.resolve();
          },
        },
        db
      );

      const signIn = async () => {
        const challenge = await auth.api.signInEmail({
          asResponse: true,
          body: credentials,
        });

        await expectResolvedWith(
          auth.api.sendTwoFactorOTP({
            headers: cookieHeader(challenge.headers),
          }),
          { status: true }
        );

        const code = messages.at(-1)?.match(/\b\d{6}\b/u)?.[0] ?? "";

        expect(code).toHaveLength(6);

        const verified = await auth.api.verifyTwoFactorOTP({
          body: { code },
          headers: cookieHeader(challenge.headers),
          returnHeaders: true,
        });

        return cookieHeader(verified.headers);
      };

      const first = await signIn();
      const second = await signIn();

      await expectResolvedWith(auth.api.getSession({ headers: first }), {
        user: { email: credentials.email },
      });
      await expectResolvedWith(auth.api.getSession({ headers: second }), {
        user: { email: credentials.email },
      });

      await expectResolved(auth.api.revokeOtherSessions({ headers: first }));
      await expectResolvedNull(auth.api.getSession({ headers: second }));
      await expectResolvedWith(auth.api.getSession({ headers: first }), {
        user: { email: credentials.email },
      });

      const user = await db.orm.public.User.where({
        email: credentials.email,
      }).firstOrThrow();

      await db.orm.public.Session.where({ userId: user.id }).updateAndCount({
        createdAt: new Date(Date.now() - 20 * 60 * 1000),
      });

      await expectRejectedWith(auth.api.listSessions({ headers: first }), {
        body: { code: "SESSION_NOT_FRESH" },
      });
    });
  });

  it("requires authenticator enrollment for Admin and supports TOTP, recovery codes, revocation and reauthentication", async () => {
    await withTestDatabase(async ({ db }) => {
      await seedCredentialUser(db, {
        ...account.admin,
        name: "Admin MFA",
        role: "admin",
      });

      const messages: { subject: string; text: string }[] = [];

      const auth = createAuth(
        {
          ...config,
          sendEmail: async (message) => {
            messages.push({ subject: message.subject, text: message.text });

            await Promise.resolve();
          },
        },
        db
      );

      await expectRejectedWith(auth.api.signInEmail({ body: account.admin }), {
        body: { code: "TOTP_ENROLLMENT_REQUIRED" },
      });

      const enrollmentHeaders = new Headers({
        [MFA_ENROLLMENT_HEADER]: mfaEnrollmentToken(config.BETTER_AUTH_SECRET),
      });

      const login = await auth.api.signInEmail({
        body: account.admin,
        headers: enrollmentHeaders,
        returnHeaders: true,
      });

      const enrollmentSession = cookieHeader(login.headers);

      const enabled = await auth.api.enableTwoFactor({
        body: { method: "totp", password: account.admin.password },
        headers: enrollmentSession,
      });

      if (enabled.method !== "totp") {
        throw new Error("Admin enrollment did not return TOTP setup.");
      }

      const secret = expectTotpSetup(enabled);

      const generated = await auth.api.generateTOTP({ body: { secret } });

      const firstTOTP = await auth.api.verifyTOTP({
        body: { code: generated.code },
        headers: enrollmentSession,
      });

      expect(firstTOTP.token).toBeTypeOf("string");

      await expectStoredTwoFactorEnabled(db, account.admin.email);

      const { backupCodes } = enabled;

      const challengeResponse = await auth.api.signInEmail({
        asResponse: true,
        body: account.admin,
      });

      const challengeBody: unknown = await challengeResponse.json();

      expect(challengeBody).toMatchObject({
        twoFactorMethods: ["totp", "otp"],
        twoFactorRedirect: true,
      });

      const challengeHeaders = cookieHeader(challengeResponse.headers);

      expectTwoFactorCookie(challengeResponse.headers);

      await expectRejectedWith(
        auth.api.sendTwoFactorOTP({ headers: challengeHeaders }),
        { body: { code: "TOTP_REQUIRED" } }
      );

      expectMessageCount(messages, 0);

      const recovery = await auth.api.verifyBackupCode({
        body: { code: backupCodes[0] ?? "" },
        headers: challengeHeaders,
        returnHeaders: true,
      });

      const recoverySessionHeaders = cookieHeader(recovery.headers);

      const recoverySession = await auth.api.getSession({
        headers: recoverySessionHeaders,
      });

      expectSessionEmail(recoverySession, account.admin.email);
      const firstSessionToken = recoverySession?.session.token ?? "";

      await expectRejected(
        auth.api.verifyBackupCode({
          body: { code: backupCodes[0] ?? "" },
          headers: challengeHeaders,
        })
      );

      const secondChallenge = await auth.api.signInEmail({
        asResponse: true,
        body: account.admin,
      });

      const secondHeaders = cookieHeader(secondChallenge.headers);

      const secondRecovery = await auth.api.verifyBackupCode({
        body: { code: backupCodes[1] ?? "" },
        headers: secondHeaders,
        returnHeaders: true,
      });

      const secondSessionHeaders = cookieHeader(secondRecovery.headers);

      const secondSession = await auth.api.getSession({
        headers: secondSessionHeaders,
      });

      expectSessionEmail(secondSession, account.admin.email);

      await auth.api.revokeOtherSessions({ headers: secondSessionHeaders });
      await expectResolvedNull(
        auth.api.getSession({ headers: recoverySessionHeaders })
      );
      await expectResolvedWith(
        auth.api.getSession({ headers: secondSessionHeaders }),
        { user: { email: account.admin.email } }
      );

      expectTokenPresent(firstSessionToken);

      const adminUser = await db.orm.public.User.where({
        email: account.admin.email,
      }).firstOrThrow();

      await db.orm.public.Session.where({
        userId: adminUser.id,
      }).updateAndCount({ createdAt: new Date(Date.now() - 20 * 60 * 1000) });

      await expectRejectedWith(
        auth.api.listSessions({ headers: secondSessionHeaders }),
        { body: { code: "SESSION_NOT_FRESH" } }
      );

      const refreshed = await auth.api.signInEmail({
        asResponse: true,
        body: account.admin,
      });

      const refreshedHeaders = cookieHeader(refreshed.headers);
      const generatedAgain = await auth.api.generateTOTP({ body: { secret } });

      const freshLogin = await auth.api.verifyTOTP({
        body: { code: generatedAgain.code },
        headers: refreshedHeaders,
        returnHeaders: true,
      });

      const freshSessionHeaders = cookieHeader(freshLogin.headers);

      const freshSession = await auth.api.getSession({
        headers: freshSessionHeaders,
      });

      expectSessionEmail(freshSession, account.admin.email);

      await expectRejected(
        auth.api.generateBackupCodes({
          body: { password: "Wrong!Password1" },
          headers: freshSessionHeaders,
        })
      );

      const replacement = await auth.api.generateBackupCodes({
        body: { password: account.admin.password },
        headers: freshSessionHeaders,
      });

      expectReplacementBackupCodes(replacement, backupCodes);

      const oldCodeChallenge = await auth.api.signInEmail({
        asResponse: true,
        body: account.admin,
      });

      await expectRejected(
        auth.api.verifyBackupCode({
          body: { code: backupCodes[2] ?? "" },
          headers: cookieHeader(oldCodeChallenge.headers),
        })
      );

      const newCodeChallenge = await auth.api.signInEmail({
        asResponse: true,
        body: account.admin,
      });

      const newCodeLogin = await auth.api.verifyBackupCode({
        body: { code: replacement.backupCodes[0] ?? "" },
        headers: cookieHeader(newCodeChallenge.headers),
        returnHeaders: true,
      });

      await expectResolvedWith(
        auth.api.getSession({ headers: cookieHeader(newCodeLogin.headers) }),
        { user: { email: account.admin.email } }
      );

      await expectRejected(
        auth.api.enableTwoFactor({
          body: { method: "otp", password: account.admin.password },
          headers: freshSessionHeaders,
        })
      );
    });
  });
});
