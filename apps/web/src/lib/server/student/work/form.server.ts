import type { ActionFailure as ActionFailurePayload } from "#lib/action-payload.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export type { ActionFailurePayload } from "#lib/action-payload.ts";

export const rawTextOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

export const trimmedTextOf = (formData: FormData, name: string) =>
  rawTextOf(formData, name).trim();

export const rawTextsOf = (formData: FormData, name: string) =>
  formData
    .getAll(name)
    .flatMap((value) => (value instanceof File ? [] : [value]));

const isObjectValue = (value: unknown): value is object =>
  typeof value === "object" && value !== null;

export const fieldErrorsFrom = (cause: unknown) => {
  if (!isObjectValue(cause) || !("fieldErrors" in cause)) {
    return {};
  }

  const candidate = cause.fieldErrors;

  if (!isObjectValue(candidate) || Array.isArray(candidate)) {
    return {};
  }

  const entries = Object.entries(candidate).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string"
  );

  return Object.fromEntries(entries);
};

export const failureOf = (
  cause: unknown,
  intent: string,
  labels?: Record<string, string>
) => {
  const failure = diagnose(cause, labels);

  const fieldErrors = {
    ...failure.fieldErrors,
    ...fieldErrorsFrom(cause),
  };

  const status =
    failure.status !== undefined &&
    failure.status >= 400 &&
    failure.status < 600
      ? failure.status
      : 400;

  const payload: ActionFailurePayload = {
    error: failure.message,
    intent,
  };

  if (Object.keys(fieldErrors).length > 0) {
    payload.fieldErrors = fieldErrors;
  }

  return { failure: payload, status };
};

export const previewText = (value: string | null | undefined, limit = 80) => {
  const compact = (value ?? "").replaceAll(/\s+/gu, " ").trim();

  if (compact.length <= limit) {
    return compact;
  }

  return `${compact.slice(0, limit - 1)}…`;
};
