import type { ActionFailure as ActionFailurePayload } from "#lib/action-payload.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export type { ActionFailurePayload } from "#lib/action-payload.ts";

export const rawTextOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

export const trimmedTextOf = (formData: FormData, name: string) =>
  rawTextOf(formData, name).trim();

export const failureOf = (
  cause: unknown,
  intent: string,
  labels?: Record<string, string>
) => {
  const failure = diagnose(cause, labels);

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

  if (failure.fieldErrors !== undefined) {
    payload.fieldErrors = failure.fieldErrors;
  }

  return { failure: payload, ok: false as const, status };
};

export const fieldFailure = (
  message: string,
  intent: string,
  field: string
) => ({
  failure: {
    error: message,
    fieldErrors: { [field]: message },
    intent,
  } satisfies ActionFailurePayload,
  ok: false as const,
  status: 400,
});
