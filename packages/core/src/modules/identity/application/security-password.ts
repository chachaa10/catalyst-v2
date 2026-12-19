import {
  isPasswordValid,
  PASSWORD_MAX_LENGTH,
  PASSWORD_POLICY_MESSAGE,
} from "@catalyst-v2/auth/password-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorize } from "./authorize";

export interface PasswordChangeFields {
  confirmPassword: string;
  currentPassword: string;
  newPassword: string;
}

export interface PasswordChangeProblem {
  fieldErrors: Record<string, string>;
  message: string;
  ok: false;
}

export interface PasswordChangeReady {
  ok: true;
  value: {
    currentPassword: string;
    newPassword: string;
  };
}

export type PasswordChangeResult = PasswordChangeReady | PasswordChangeProblem;

export const validatePasswordChange = Effect.fn(
  "identity.validatePasswordChange"
)(function* validatePasswordChange(input: {
  actor: Actor;
  fields: PasswordChangeFields;
}) {
  yield* authorize({
    action: "update",
    actor: input.actor,
    resource: "account",
    targetType: "user",
  });

  const fieldErrors: Record<string, string> = {};
  const newPassword = input.fields.newPassword;

  if (input.fields.currentPassword.length === 0) {
    fieldErrors["currentPassword"] = "Enter your current password.";
  }

  if (newPassword.length === 0) {
    fieldErrors["newPassword"] = "Enter a new password.";
  } else if (newPassword.length > PASSWORD_MAX_LENGTH) {
    fieldErrors["newPassword"] =
      `Keep the new password to ${PASSWORD_MAX_LENGTH} characters.`;
  } else if (!isPasswordValid(newPassword)) {
    fieldErrors["newPassword"] = PASSWORD_POLICY_MESSAGE;
  }

  if (
    newPassword.length > 0 &&
    input.fields.newPassword !== input.fields.confirmPassword
  ) {
    fieldErrors["confirmPassword"] = "The new passwords do not match.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    const problem: PasswordChangeProblem = {
      fieldErrors,
      message: Object.values(fieldErrors).join(" "),
      ok: false,
    };

    return problem;
  }

  const ready: PasswordChangeReady = {
    ok: true,
    value: {
      currentPassword: input.fields.currentPassword,
      newPassword,
    },
  };

  return ready;
});
