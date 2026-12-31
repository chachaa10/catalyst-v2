import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_POLICY_MESSAGE,
} from "@catalyst-v2/auth/password-policy";
import type {
  AccountSecurityView,
  Actor,
  PasswordChangeFieldReason,
} from "@catalyst-v2/core/identity";
import {
  readAccountSecurity,
  revokeAccountSession,
  revokeOtherAccountSessions,
  validatePasswordChange,
} from "@catalyst-v2/core/identity";
import { Predicate } from "effect";

import { deviceLabel } from "#lib/features/student/account/security/helpers.ts";
import type { SecurityActionData } from "#lib/features/student/account/security/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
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
) => {
  const failure = diagnose(cause, labels);

  const payload: SecurityActionData = {
    error: failure.message,
    intent,
  };

  if (failure.fieldErrors !== undefined) {
    payload.fieldErrors = failure.fieldErrors;
  }

  const status =
    failure.status !== undefined &&
    failure.status >= 400 &&
    failure.status < 600
      ? failure.status
      : 400;

  return {
    failure: payload,
    ok: false,
    status,
  } satisfies SecurityOutcome<SecuritySuccess>;
};

const numberProperty = (cause: unknown, key: string) => {
  if (!Predicate.hasProperty(cause, key)) {
    return null;
  }

  const value = cause[key];

  return Predicate.isNumber(value) ? value : null;
};

const textProperty = (cause: unknown, key: string) => {
  if (!Predicate.hasProperty(cause, key)) {
    return null;
  }

  const value = cause[key];

  return Predicate.isString(value) ? value : null;
};

const fieldFacts = (cause: unknown) => {
  if (!Predicate.isObjectOrArray(cause)) {
    return { code: null, message: null, status: null };
  }

  const bodyValue = Predicate.hasProperty(cause, "body") ? cause.body : null;
  const body = Predicate.isObjectOrArray(bodyValue) ? bodyValue : null;

  const code = textProperty(body, "code");

  const message =
    textProperty(body, "message") ?? textProperty(cause, "message");

  const status =
    numberProperty(cause, "statusCode") ?? numberProperty(cause, "status");

  return { code, message, status };
};

const passwordChangeFailure = (cause: unknown, intent: string) => {
  const { code, message, status } = fieldFacts(cause);
  const lowered = message?.toLowerCase() ?? "";

  if (code === "INVALID_PASSWORD" || lowered.includes("invalid password")) {
    const text = "The current password is not correct.";

    return {
      failure: {
        error: text,
        fieldErrors: { currentPassword: text },
        intent,
      },
      ok: false,
      status: 400,
    } satisfies SecurityOutcome<SecuritySuccess>;
  }

  if (
    code === "CREDENTIAL_ACCOUNT_NOT_FOUND" ||
    lowered.includes("credential account not found")
  ) {
    return {
      failure: {
        error:
          "This account does not have a password to change. Contact Admin.",
        intent,
      },
      ok: false,
      status: 400,
    } satisfies SecurityOutcome<SecuritySuccess>;
  }

  if (status === 429) {
    return {
      failure: {
        error: "Too many attempts. Wait a moment and try again.",
        intent,
      },
      ok: false,
      status: 429,
    } satisfies SecurityOutcome<SecuritySuccess>;
  }

  console.error("[student-security] password change failed", cause);

  return {
    failure: {
      error: "We could not change your password. Try again.",
      intent,
    },
    ok: false,
    status: 500,
  } satisfies SecurityOutcome<SecuritySuccess>;
};

export const readSecurityPage = async (input: {
  actor: Actor;
  currentSessionToken: string;
}) => {
  const result = await runServerEffect(
    readAccountSecurity({
      actor: input.actor,
      currentSessionToken: input.currentSessionToken,
      now: new Date(),
    })
  );

  if (!result.ok) {
    return {
      kind: "error",
      message: diagnose(result.error).message,
    } satisfies SecurityReadResult;
  }

  return { kind: "ready", value: result.value } satisfies SecurityReadResult;
};

const passwordChangeFieldMessage = (reason: PasswordChangeFieldReason) => {
  if (reason === "current_password_required") {
    return "Enter your current password.";
  }

  if (reason === "new_password_required") {
    return "Enter a new password.";
  }

  if (reason === "new_password_too_long") {
    return `Keep the new password to ${PASSWORD_MAX_LENGTH} characters.`;
  }

  if (reason === "new_password_policy_invalid") {
    return PASSWORD_POLICY_MESSAGE;
  }

  return "The new passwords do not match.";
};

export const changePasswordFromForm = async (input: {
  actor: Actor;
  formData: FormData;
  headers: Headers;
  intent: string;
}) => {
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

  const validation = checked.value;

  if (!validation.ok) {
    const fieldErrors = Object.fromEntries(
      Object.entries(validation.fieldErrors).map(([field, reason]) => [
        field,
        passwordChangeFieldMessage(reason),
      ])
    );

    return {
      failure: {
        error: Object.values(fieldErrors).join(" "),
        fieldErrors,
        intent: input.intent,
      },
      ok: false,
      status: 400,
    } satisfies SecurityOutcome<SecuritySuccess>;
  }

  const changed = await settle(
    async () =>
      await auth.api.changePassword({
        body: {
          currentPassword: validation.value.currentPassword,
          newPassword: validation.value.newPassword,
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
  } satisfies SecurityOutcome<SecuritySuccess>;
};

export const revokeSessionFromForm = async (input: {
  actor: Actor;
  currentSessionToken: string;
  formData: FormData;
  intent: string;
}) => {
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

  const address = result.value.ipAddress ?? "an unrecorded IP address";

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
  } satisfies SecurityOutcome<unknown>;
};

export const revokeOtherSessionsFromForm = async (input: {
  actor: Actor;
  currentSessionToken: string;
  intent: string;
}) => {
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
              title:
                count === 1
                  ? "Other session signed out"
                  : "Other sessions signed out",
            },
    },
  } satisfies SecurityOutcome<unknown>;
};
