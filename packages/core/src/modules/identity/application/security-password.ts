import {
  isPasswordValid,
  PASSWORD_MAX_LENGTH,
} from "@catalyst-v2/auth/password-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorize } from "./authorize";

export interface PasswordChangeFields {
  confirmPassword: string;
  currentPassword: string;
  newPassword: string;
}

export type PasswordChangeFieldReason =
  | "current_password_required"
  | "new_password_required"
  | "new_password_too_long"
  | "new_password_policy_invalid"
  | "new_password_mismatch";

export interface PasswordChangeProblem {
  fieldErrors: Record<string, PasswordChangeFieldReason>;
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

  const fieldErrors: Record<string, PasswordChangeFieldReason> = {};
  const { newPassword } = input.fields;

  if (input.fields.currentPassword.length === 0) {
    fieldErrors["currentPassword"] = "current_password_required";
  }

  if (newPassword.length === 0) {
    fieldErrors["newPassword"] = "new_password_required";
  } else if (newPassword.length > PASSWORD_MAX_LENGTH) {
    fieldErrors["newPassword"] = "new_password_too_long";
  } else if (!isPasswordValid(newPassword)) {
    fieldErrors["newPassword"] = "new_password_policy_invalid";
  }

  if (
    newPassword.length > 0 &&
    input.fields.newPassword !== input.fields.confirmPassword
  ) {
    fieldErrors["confirmPassword"] = "new_password_mismatch";
  }

  if (Object.keys(fieldErrors).length > 0) {
    const problem: PasswordChangeProblem = {
      fieldErrors,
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
