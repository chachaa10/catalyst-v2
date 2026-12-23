import { randomBytes } from "node:crypto";

import {
  clearMfaEnrollmentSetup,
  loadMfaEnrollmentSetup,
  saveMfaEnrollmentSetup,
} from "@catalyst-v2/core/identity";
import type { Database } from "@catalyst-v2/db";
import type { Cookies } from "@sveltejs/kit";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { Predicate, Schema } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { settle } from "#lib/settle.ts";
import { ENV } from "@/env.server";
import { auth } from "@/services";

export const MFA_SETUP_COOKIE = "catalyst_mfa_setup";
export const MFA_SETUP_TTL_SECONDS = 10 * 60;

const setupCookiePattern = /^[a-f0-9]{64}$/u;

const setupPayloadSchema = Schema.Struct({
  backupCodes: Schema.Array(Schema.String),
  headers: Schema.Array(Schema.String),
  totpURI: Schema.String,
  userId: Schema.String,
});

export type EnrollmentSetupPayload = Schema.Schema.Type<
  typeof setupPayloadSchema
>;

const encryptedSetupSchema = Schema.fromJsonString(setupPayloadSchema);

type SameSite = "lax" | "none" | "strict";

interface CookieState {
  maxAge: number;
  path: string;
  sameSite: SameSite;
  secure: boolean;
}

const isSecure = (ENV.BETTER_AUTH_URL ?? "").startsWith("https://");

const defaultCookieState: CookieState = {
  maxAge: 60 * 60 * 24 * 7,
  path: "/",
  sameSite: "lax",
  secure: isSecure,
};

const valueOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

export const formText = valueOf;

const applyCookieAttribute = (state: CookieState, rawAttribute: string) => {
  const attribute = rawAttribute.trim();
  const lowered = attribute.toLowerCase();

  if (lowered.startsWith("max-age=")) {
    const parsed = Number(lowered.slice("max-age=".length));

    const maxAge =
      Number.isFinite(parsed) && parsed >= 0 ? parsed : state.maxAge;

    return { ...state, maxAge };
  }

  if (lowered.startsWith("path=")) {
    return { ...state, path: attribute.slice("path=".length) || "/" };
  }

  if (lowered === "samesite=strict") {
    return { ...state, sameSite: "strict" as const };
  }

  if (lowered === "samesite=none") {
    return { ...state, sameSite: "none" as const };
  }

  if (lowered === "secure") {
    return { ...state, secure: true };
  }

  return state;
};

const forwardCookieHeader = (cookies: Cookies, header: string) => {
  const [pair = "", ...attributes] = header.split(";");
  const separator = pair.indexOf("=");
  const name = separator === -1 ? "" : pair.slice(0, separator).trim();
  const rawValue = separator === -1 ? "" : pair.slice(separator + 1).trim();

  const value = rawValue
    .replaceAll("%2F", "/")
    .replaceAll("%2f", "/")
    .replaceAll("%3D", "=")
    .replaceAll("%3d", "=")
    .replaceAll("%2B", "+");

  if (!name) {
    return;
  }

  let state = defaultCookieState;

  for (const attribute of attributes) {
    state = applyCookieAttribute(state, attribute);
  }

  cookies.set(name, value, {
    httpOnly: true,
    maxAge: state.maxAge,
    path: state.path,
    sameSite: state.sameSite,
    secure: state.secure,
  });
};

export const forwardSetCookies = (cookies: Cookies, headers: Headers) => {
  for (const header of headers.getSetCookie()) {
    forwardCookieHeader(cookies, header);
  }
};

export const forwardSetCookieHeaders = (
  cookies: Cookies,
  headers: readonly string[]
) => {
  for (const header of headers) {
    forwardCookieHeader(cookies, header);
  }
};

export const requestHeadersFromSetCookies = (headers: readonly string[]) => {
  const pairs = headers.flatMap((header) => {
    const pair = header.split(";")[0] ?? "";

    return pair !== "" && !pair.endsWith("=") ? [pair] : [];
  });

  return new Headers({ cookie: pairs.join("; ") });
};

export const requestHeadersFromResponse = (headers: Headers) =>
  requestHeadersFromSetCookies(headers.getSetCookie());

export const createEnrollmentSetup = async (input: {
  cookies: Cookies;
  database: Database;
  headers: Headers;
  payload: Omit<EnrollmentSetupPayload, "headers">;
}) => {
  const token = randomBytes(32).toString("hex");

  const stored = await symmetricEncrypt({
    data: JSON.stringify({
      ...input.payload,
      headers: input.headers.getSetCookie(),
    }),
    key: ENV.BETTER_AUTH_SECRET,
  });

  const saved = await runServerEffect(
    saveMfaEnrollmentSetup({
      encryptedValue: stored,
      expiresAt: new Date(Date.now() + MFA_SETUP_TTL_SECONDS * 1000),
      token,
    })
  );

  if (!saved.ok) {
    throw saved.error;
  }

  input.cookies.set(MFA_SETUP_COOKIE, token, {
    httpOnly: true,
    maxAge: MFA_SETUP_TTL_SECONDS,
    path: "/",
    sameSite: "lax",
    secure: isSecure,
  });

  return token;
};

export const readEnrollmentSetup = async (input: {
  cookies: Cookies;
  database: Database;
}) => {
  const token = input.cookies.get(MFA_SETUP_COOKIE);

  if (token === undefined || !setupCookiePattern.test(token)) {
    return null;
  }

  const loaded = await runServerEffect(
    loadMfaEnrollmentSetup({ now: new Date(), token })
  );

  if (!loaded.ok) {
    throw loaded.error;
  }

  if (loaded.value === null) {
    return null;
  }

  const encryptedValue = loaded.value;

  const decrypted = await settle(
    async () =>
      await symmetricDecrypt({
        data: encryptedValue,
        key: ENV.BETTER_AUTH_SECRET,
      })
  );

  if (!decrypted.ok) {
    return null;
  }

  const decoded = Schema.decodeOption(encryptedSetupSchema)(decrypted.value);

  if (decoded._tag === "None") {
    return null;
  }

  return { setup: decoded.value, token };
};

export const consumeEnrollmentSetup = async (input: {
  cookies: Cookies;
  database: Database;
  token: string;
}) => {
  const cleared = await runServerEffect(
    clearMfaEnrollmentSetup({ token: input.token })
  );

  if (!cleared.ok) {
    throw cleared.error;
  }

  input.cookies.delete(MFA_SETUP_COOKIE, { path: "/" });
};

const textProperty = (cause: unknown, key: string) => {
  if (!Predicate.isObject(cause) || !(key in cause)) {
    return null;
  }

  const field = cause[key];

  return Predicate.isString(field) ? field : null;
};

export const authErrorCode = (cause: unknown) => {
  if (!Predicate.isObject(cause)) {
    return null;
  }

  const body = "body" in cause ? cause["body"] : null;

  return textProperty(body, "code");
};

export interface ReauthFailure {
  error: string;
  fieldErrors: Record<string, string>;
  status: number;
}

export const verifyAdminReauth = async (input: {
  code: string;
  headers: Headers;
  password: string;
}) => {
  const verified = await settle(
    async () =>
      await auth.api.verifyPassword({
        body: { password: input.password },
        headers: input.headers,
      })
  );

  if (!verified.ok || !verified.value.status) {
    const error = "Check your current password and try again.";

    return {
      failure: {
        error,
        fieldErrors: { password: error },
        status: 403,
      },
      ok: false as const,
    };
  }

  const totp = await settle(
    async () =>
      await auth.api.verifyTOTP({
        body: { code: input.code.trim() },
        headers: input.headers,
      })
  );

  if (!totp.ok) {
    const code = authErrorCode(totp.error);

    if (code === "INVALID_CODE" || code === "TOTP_NOT_ENABLED") {
      const error = "Enter the current code from your authenticator app.";

      return {
        failure: {
          error,
          fieldErrors: { code: error },
          status: 400,
        },
        ok: false as const,
      };
    }

    if (
      code === "ACCOUNT_TEMPORARILY_LOCKED" ||
      code === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE"
    ) {
      return {
        failure: {
          error: "Too many attempts. Wait a moment and try again.",
          fieldErrors: {},
          status: 429,
        },
        ok: false as const,
      };
    }

    return {
      failure: {
        error: "We could not confirm your identity. Try again.",
        fieldErrors: {},
        status: 400,
      },
      ok: false as const,
    };
  }

  return { ok: true as const };
};

export interface MfaOverview {
  enabled: boolean;
  recoveryCodesRemaining: number;
  recoveryCodesTotal: number;
  role: "admin" | "adviser" | "auditor" | "company_representative" | "student";
  totpConfigured: boolean;
}

export const readMfaOverview = async (input: {
  database: Database;
  role: MfaOverview["role"];
  twoFactorEnabled: boolean;
  userId: string;
}) => {
  if (input.role !== "admin") {
    return {
      enabled: input.twoFactorEnabled,
      recoveryCodesRemaining: 0,
      recoveryCodesTotal: 0,
      role: input.role,
      totpConfigured: false,
    };
  }

  const userId = /^\d+$/u.test(input.userId) ? BigInt(input.userId) : null;

  const row =
    userId === null
      ? null
      : await input.database.twoFactor.findFirst({
          select: { id: true },
          where: { userId, verified: true },
        });

  if (row === null) {
    return {
      enabled: false,
      recoveryCodesRemaining: 0,
      recoveryCodesTotal: 10,
      role: input.role,
      totpConfigured: false,
    };
  }

  const viewed = await settle(
    async () =>
      await auth.api.viewBackupCodes({
        body: { userId: input.userId },
      })
  );

  const remaining =
    viewed.ok && Array.isArray(viewed.value.backupCodes)
      ? viewed.value.backupCodes.length
      : 0;

  return {
    enabled: true,
    recoveryCodesRemaining: remaining,
    recoveryCodesTotal: 10,
    role: input.role,
    totpConfigured: true,
  };
};

export const readBackupCodes = async (userId: string) => {
  const viewed = await settle(
    async () => await auth.api.viewBackupCodes({ body: { userId } })
  );

  return viewed.ok ? viewed.value.backupCodes : [];
};
