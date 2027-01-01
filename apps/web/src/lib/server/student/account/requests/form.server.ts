import { Predicate } from "effect";

import type { ActionFailurePayload } from "#lib/action-payload.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export interface RequestFailurePayload extends ActionFailurePayload {
  values?: Record<string, string | boolean>;
}

export type RequestWriteOutcome<Value> =
  | { ok: true; value: Value }
  | { failure: RequestFailurePayload; ok: false; status: number };

export const formText = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

export const formBoolean = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value === "on" || value === "true" || value === "1";
};

const fieldErrorsFrom = (cause: unknown) => {
  if (
    !Predicate.isObjectOrArray(cause) ||
    !Predicate.hasProperty(cause, "fieldErrors")
  ) {
    return {};
  }

  const candidate = cause.fieldErrors;

  if (!Predicate.isObject(candidate)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(candidate).filter((entry): entry is [string, string] =>
      Predicate.isString(entry[1])
    )
  );
};

export const requestFailure = (
  cause: unknown,
  intent: string,
  labels?: Record<string, string>,
  values?: Record<string, string | boolean>
) => {
  const failure = diagnose(cause, labels);

  const fieldErrors = {
    ...failure.fieldErrors,
    ...fieldErrorsFrom(cause),
  };

  const payload: RequestFailurePayload = {
    error: failure.message,
    intent,
  };

  if (Object.keys(fieldErrors).length > 0) {
    payload.fieldErrors = fieldErrors;
  }

  if (values !== undefined) {
    payload.values = values;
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
  } satisfies RequestWriteOutcome<unknown>;
};
