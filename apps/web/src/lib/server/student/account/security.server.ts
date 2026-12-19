import type {
  AccountSecurityView,
  Actor,
  RevokeOthersSummary,
  RevokedSessionSummary,
} from "@catalyst-v2/core/identity";
import {
  readAccountSecurity,
  revokeAccountSession,
  revokeOtherAccountSessions,
  validatePasswordChange,
} from "@catalyst-v2/core/identity";
import { deviceLabel } from "#lib/features/student/account/security/helpers.ts";
import type { SecurityActionData } from "#lib/features/student/account/security/types.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { settle } from "#lib/settle.ts";
import { auth } from "@/services";

export type SecurityReadResult =
  | { kind: "error"; message: string }
  | { kind: "ready"; value: AccountSecurityView };

export interface SecuritySuccess {
  intent: string;
  saved: {
    text: string;
    title: string;
  };
}

export type SecurityOutcome<Value> =
  | { ok: true; value: Value }
  | { failure: SecurityActionData; ok: false; status: number };

const formText = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

const failureOf = (
  cause: unknown,
  intent: string,
  labels?: Record<string, string>
): SecurityOutcome<never> => {
  const failure = diagnose(cause, labels);
  const payload: SecurityActionData = {
    error: failure.message,
    intent,
  };

  if (failure.fieldErrors !== undefined) {
    payload.fieldErrors = failure.fieldErrors;
  }

  const status =
    failure.status !== undefined && failure.status >= 400 && failure.status < 600
      ? failure.status
      : 400;

  return { failure: payload, ok: false, status };
};

const fieldFacts = (cause: unknown) => {
  if (typeof cause !== "object" || cause === null) {
    return { code: null, message: null, status: null };
  }

  const statusValue =
    "statusCode" in cause && typeof cause.statusCode === "number"
      ? cause.statusCode
      : "status" in cause && typeof cause.status === "number"
        ? cause.status
        : null;
  const body =
    "body" in cause && typeof cause.body === "object" && cause.body !== null
      ? cause.body
      : null;

  const code =
    body !== null && "code" in body && typeof body.code === "string"
      ? body.code
      : null;
  const message =
    body !== null && "message" in body && typeof body.message === "string"
      ? body.message
      : "message" in cause && typeof cause.message === "string"
        ? cause.message
        : null;

  return { code, message, status: statusValue };
};

const passwordChangeFailure = (
  cause: unknown,
  intent: string
): SecurityOutcome<never> => {
  const { code, message, status } = fieldFacts(cause);
  const lowered = message?.toLowerCase() ?? "";

  if (
    code === "INVALID_PASSWORD" ||
    lowered.includes("invalid password")
  ) {
    const text = "The current password is not correct.";
    return {
      failure: {
        error: text,
        fieldErrors: { currentPassword: text },
        intent,
      },
      ok: false,
      status: 400,
    };
  }

  if (
    code === "CREDENTIAL_ACCOUNT_NOT_FOUND" ||
    lowered.includes("credential account not found")
  ) {
    return {
      failure: {
        error: "This account does not have a password to change. Contact Admin.",
        intent,
      },
      ok: false,
      status: 400,
    };
  }

  if (status === 429) {
    return {
      failure: {
        error: "Too many attempts. Wait a moment and try again.",
        intent,
      },
      ok: false,
      status: 429,
    };
  }

  console.error("[student-security] password change failed", cause);

  return {
    failure: {
      error: "We could not change your password. Try again.",
      intent,
    },
    ok: false,
    status: 500,
  };
};

export const readSecurityPage = async (input: {
  actor: Actor;
  currentSessionToken: string;
}): Promise<SecurityReadResult> => {
  const result = await runServerEffect(
    readAccountSecurity({
      actor: input.actor,
      currentSessionToken: input.currentSessionToken,
      now: new Date(),
    })
  );

  if (!result.ok) {
    return { kind: "error", message: diagnose(result.error).message };
  }

  return { kind: "ready", value: result.value };
};

export const changePasswordFromForm = async (input: {
  actor: Actor;
  formData: FormData;
  headers: Headers;
  intent: string;
}): Promise<SecurityOutcome<SecuritySuccess>> => {
  const checked = await runServerEffect(
    validatePasswordChange({
      actor: input.actor,
      fields: {
        confirmPassword: formText(input.formData, "confirmPassword"),
        currentPassword: formText(input.formData, "currentPassword"),
        newPassword: formText(input.formData, "newPassword"),
      },
    })
  );

  if (!checked.ok) {
    return failureOf(checked.error, input.intent);
  }

  if (!checked.value.ok) {
    return {
      failure: {
        error: checked.value.message,
        fieldErrors: checked.value.fieldErrors,
        intent: input.intent,
      },
      ok: false,
      status: 400,
    };
  }

  const changed = await settle(
    async () =>
      await auth.api.changePassword({
        body: {
          currentPassword: checked.value.value.currentPassword,
          newPassword: checked.value.value.newPassword,
          revokeOtherSessions: false,
        },
        headers: input.headers,
      })
  );

  if (!changed.ok) {
    return passwordChangeFailure(changed.error, input.intent);
  }

  return {
    ok: true,
    value: {
      intent: input.intent,
      saved: {
        text: "Your password changed. Use the new password the next time you sign in. Other sessions stay signed in.",
        title: "Password changed",
      },
    },
  };
};

export const revokeSessionFromForm = async (input: {
  actor: Actor;
  currentSessionToken: string;
  formData: FormData;
  intent: string;
}): Promise<SecurityOutcome<SecuritySuccess & { revoked: RevokedSessionSummary }>> => {
  const result = await runServerEffect(
    revokeAccountSession({
      actor: input.actor,
      currentSessionToken: input.currentSessionToken,
      now: new Date(),
      sessionId: formText(input.formData, "sessionId"),
    })
  );

  if (!result.ok) {
    return failureOf(result.error, input.intent);
  }

  const device = deviceLabel(result.value.userAgent);
  const address =
    result.value.ipAddress === null
      ? "an unrecorded IP address"
      : result.value.ipAddress;

  return {
    ok: true,
    value: {
      intent: input.intent,
      revoked: result.value,
      saved: {
        text: `Signed out the session on ${device} at ${address}. That device must sign in again.`,
        title: "Session signed out",
      },
    },
  };
};

export const revokeOtherSessionsFromForm = async (input: {
  actor: Actor;
  currentSessionToken: string;
  intent: string;
}): Promise<SecurityOutcome<SecuritySuccess & { result: RevokeOthersSummary }>> => {
  const result = await runServerEffect(
    revokeOtherAccountSessions({
      actor: input.actor,
      currentSessionToken: input.currentSessionToken,
      now: new Date(),
    })
  );

  if (!result.ok) {
    return failureOf(result.error, input.intent);
  }

  const count = result.value.revoked;

  return {
    ok: true,
    value: {
      intent: input.intent,
      result: result.value,
      saved:
        count === 0
          ? {
              text: "No other active sessions to sign out. This session stays signed in.",
              title: "No other sessions",
            }
          : {
              text: `Signed out ${count} other ${count === 1 ? "session" : "sessions"}. This session stays signed in.`,
              title: count === 1 ? "Other session signed out" : "Other sessions signed out",
            },
    },
  };
};
