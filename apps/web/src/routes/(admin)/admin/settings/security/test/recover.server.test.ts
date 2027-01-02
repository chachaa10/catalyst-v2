import { createRequestLogger } from "evlog";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { testTracing } from "#lib/server/test/tracing.ts";

interface ReauthSuccess {
  ok: true;
}

interface ReauthFailure {
  failure: {
    error: string;
    fieldErrors: Record<string, string>;
    status: number;
  };
  ok: false;
}

type ReauthResult = ReauthFailure | ReauthSuccess;

interface RecoveryResult {
  error?: { code: string; message: string };
  ok: boolean;
  value?: { email: string } | null;
}

interface RecoverHarness {
  issueRecoveryCalls: number;
  reauthResult: ReauthResult;
  requireAdminCalls: number;
  result: RecoveryResult;
  sendMailCalls: number;
}

const harness = vi.hoisted<RecoverHarness>(() => ({
  issueRecoveryCalls: 0,
  reauthResult: { ok: true },
  requireAdminCalls: 0,
  result: { ok: true, value: null },
  sendMailCalls: 0,
}));

const adminServerPath = "#lib/server/admin.server.ts";
const effectResultServerPath = "#lib/server/effect-result.server.ts";
const mfaServerPath = "#lib/server/mfa.server.ts";
const mailServerPath = "#lib/mail.server.ts";
const identityPublicPath = "@catalyst-v2/core/identity";
const servicesPath = "@/services";

vi.doMock(import(adminServerPath), () => ({
  appErrorMessage: String,
  requireAdmin: () => {
    harness.requireAdminCalls += 1;

    return {
      actor: { id: "actor-1", role: "admin", userId: "1" },
      user: { id: "1" },
    };
  },
}));

vi.doMock(import(effectResultServerPath), () => ({
  runServerEffect: () => harness.result,
}));

vi.doMock(import(mfaServerPath), () => ({
  forwardSetCookieHeaders: () => {},
  readBackupCodes: () => [],
  readMfaOverview: () => ({
    enabled: true,
    recoveryCodesRemaining: 0,
    recoveryCodesTotal: 0,
    role: "admin",
    totpConfigured: true,
  }),
  verifyAdminReauth: () => harness.reauthResult,
}));

vi.doMock(import(mailServerPath), () => ({
  sendMail: async () => {
    harness.sendMailCalls += 1;

    await Promise.resolve();
  },
}));

vi.doMock(import(identityPublicPath), () => ({
  isIdentityError: () => false,
  issueRecovery: () => {
    harness.issueRecoveryCalls += 1;

    return null;
  },
  readAccountSecurity: () => null,
  revokeAccountSession: () => null,
  revokeOtherAccountSessions: () => null,
  validatePasswordChange: () => null,
}));

vi.doMock(import(servicesPath), () => ({
  auth: { api: {} },
  db: {},
}));

const { actions } =
  await import("@/routes/(admin)/admin/settings/security/+page.server.ts");

type SaveActionEvent = Parameters<typeof actions.save>[0];

interface ActionFailureResult {
  data?: {
    error?: string;
    fieldErrors?: Record<string, string>;
  };
  status: number;
}

const isFailure = (value: unknown): value is ActionFailureResult =>
  typeof value === "object" &&
  value !== null &&
  "status" in value &&
  "data" in value;

const recoverEvent = (fields: readonly (readonly [string, string])[]) => {
  const formData = new FormData();

  formData.append("intent", "recovery");

  for (const [key, value] of fields) {
    formData.append(key, value);
  }

  const event: SaveActionEvent = {
    cookies: {
      delete() {},
      get: () => "",
      getAll: () => [],
      parse: () => ({ name: "", value: "" }),
      set() {},
      serialize: () => "",
    },
    fetch: globalThis.fetch,
    getClientAddress: () => "127.0.0.1",
    isDataRequest: false,
    isRemoteRequest: false,
    isSubRequest: false,
    locals: {
      log: createRequestLogger(),
      session: null,
    },
    params: {},
    platform: undefined,
    request: new Request("http://localhost/admin/settings/security", {
      body: formData,
      method: "POST",
    }),
    route: { id: "/(admin)/admin/settings/security" },
    setHeaders() {},
    tracing: testTracing,
    url: new URL("http://localhost/admin/settings/security"),
  };

  return event;
};

const recoveredEmail = "student@example.test";

const validRecoveryFields = [
  ["adminPassword", "AdminPass1!"],
  ["recoveryEmail", recoveredEmail],
  ["totpCode", "123456"],
] as const;

describe("security recover action", () => {
  beforeEach(() => {
    harness.issueRecoveryCalls = 0;
    harness.reauthResult = { ok: true };
    harness.requireAdminCalls = 0;
    harness.result = { ok: true, value: null };
    harness.sendMailCalls = 0;
  });

  afterAll(() => {
    vi.doUnmock(adminServerPath);
    vi.doUnmock(effectResultServerPath);
    vi.doUnmock(mfaServerPath);
    vi.doUnmock(mailServerPath);
    vi.doUnmock(identityPublicPath);
    vi.doUnmock(servicesPath);
  });

  it("returns the recovered email without sending mail directly", async () => {
    harness.result = { ok: true, value: { email: recoveredEmail } };

    const result: unknown = await actions.save(
      recoverEvent(validRecoveryFields)
    );

    expect(result).toStrictEqual({ recovered: recoveredEmail });
    expect(harness.issueRecoveryCalls).toBe(1);
    expect(harness.requireAdminCalls).toBeGreaterThan(0);
    expect(harness.sendMailCalls).toBe(0);
  });

  it("reports an ineligible account as a recovery email field error", async () => {
    harness.result = { ok: true, value: null };

    const result: unknown = await actions.save(
      recoverEvent(validRecoveryFields)
    );

    if (!isFailure(result)) {
      throw new Error("Expected a recovery failure result.");
    }

    expect(result.status).toBe(400);
    expect(result.data?.error).toBe(
      "Choose an active school account with a verified email."
    );
    expect(result.data?.fieldErrors).toStrictEqual({
      recoveryEmail: "This account is ineligible for assisted recovery.",
    });
    expect(harness.sendMailCalls).toBe(0);
  });

  it("reports a humanized failure when issue recovery fails", async () => {
    harness.result = {
      error: { code: "DATABASE", message: "queue unavailable" },
      ok: false,
    };

    const result: unknown = await actions.save(
      recoverEvent(validRecoveryFields)
    );

    if (!isFailure(result)) {
      throw new Error("Expected a recovery failure result.");
    }

    expect(result.status).toBe(500);
    expect(result.data?.error).toBe(
      "Recovery could not start. Try again later."
    );
    expect(harness.sendMailCalls).toBe(0);
  });

  it("keeps reauthentication field errors before issuing recovery", async () => {
    harness.reauthResult = {
      failure: {
        error: "Check your current password and try again.",
        fieldErrors: { password: "Check your current password and try again." },
        status: 403,
      },
      ok: false,
    };

    const result: unknown = await actions.save(
      recoverEvent(validRecoveryFields)
    );

    if (!isFailure(result)) {
      throw new Error("Expected a reauthentication failure result.");
    }

    expect(result.status).toBe(403);
    expect(result.data?.error).toBe(
      "Check your current password and try again."
    );
    expect(result.data?.fieldErrors).toStrictEqual({
      adminPassword: "Check your current password and try again.",
    });
    expect(harness.issueRecoveryCalls).toBe(0);
    expect(harness.sendMailCalls).toBe(0);
  });
});
