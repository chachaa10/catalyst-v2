import type { Actor } from "@catalyst-v2/core/identity";
import {
  listOwnDataRequests,
  submitDataRequest,
} from "@catalyst-v2/core/reporting";
import type { DataRequestRow } from "@catalyst-v2/core/reporting";
import { Schema } from "effect";

import { dataRequestTypeLabel } from "#lib/features/student/account/data-requests/helpers.ts";
import type {
  DataRequestActionData,
  DataRequestSavedData,
} from "#lib/features/student/account/data-requests/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export type DataRequestsReadResult =
  | { kind: "error"; message: string }
  | { kind: "ready"; value: DataRequestRow[] };

export interface DataRequestSuccess {
  intent: string;
  saved: DataRequestSavedData;
}

export type DataRequestOutcome<Value> =
  | { ok: true; value: Value }
  | { failure: DataRequestActionData; ok: false; status: number };

const dataRequestFormSchema = Schema.Struct({
  details: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  type: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

const formText = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

const fieldLabels = {
  details: "request details",
  type: "request type",
};

const failureOf = (cause: unknown, intent: string) => {
  const failure = diagnose(cause, fieldLabels);

  const payload: DataRequestActionData = {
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
  } satisfies DataRequestOutcome<DataRequestSuccess>;
};

export const readDataRequestsPage = async (input: { actor: Actor }) => {
  const result = await runServerEffect(
    listOwnDataRequests({ actor: input.actor, now: new Date() })
  );

  if (!result.ok) {
    return {
      kind: "error",
      message: diagnose(result.error).message,
    } satisfies DataRequestsReadResult;
  }

  return {
    kind: "ready",
    value: result.value,
  } satisfies DataRequestsReadResult;
};

export const submitDataRequestFromForm = async (input: {
  actor: Actor;
  formData: FormData;
  intent: string;
}) => {
  const raw = {
    details: formText(input.formData, "details"),
    type: formText(input.formData, "type"),
  };

  const decoded = await runServerEffect(
    Schema.decodeEffect(dataRequestFormSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return failureOf(decoded.error, input.intent);
  }

  const result = await runServerEffect(
    submitDataRequest({
      actor: input.actor,
      details: decoded.value.details,
      now: new Date(),
      type: decoded.value.type,
    })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);
    const { message } = failure;
    const lowered = message.toLowerCase();
    const fieldErrors: Record<string, string> = {};

    if (lowered.includes("request type")) {
      fieldErrors["type"] = message;
    } else if (lowered.includes("detail")) {
      fieldErrors["details"] = message;
    }

    const payload: DataRequestActionData = {
      error: message,
      intent: input.intent,
    };

    if (Object.keys(fieldErrors).length > 0) {
      payload.fieldErrors = fieldErrors;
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
    } satisfies DataRequestOutcome<DataRequestSuccess>;
  }

  const created = result.value;
  const typeLabel = dataRequestTypeLabel(created.type);
  const article = /^[aeiou]/iu.test(typeLabel) ? "an" : "a";

  return {
    ok: true,
    value: {
      intent: input.intent,
      saved: {
        reference: created.id,
        text: `Submitted ${article} ${typeLabel.toLowerCase()} request. It waits for Admin review in the restricted privacy queue and appears first in your list below.`,
        title: "Data request submitted",
      },
    },
  } satisfies DataRequestOutcome<DataRequestSuccess>;
};
