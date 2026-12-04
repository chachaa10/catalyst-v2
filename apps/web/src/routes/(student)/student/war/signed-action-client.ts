import type { ActionResult } from "$app/forms";
import { deserialize } from "$app/forms";

import { settle } from "#lib/settle.ts";
import type { Settled } from "#lib/settle.ts";

import type { DraftFailure, DraftOutcome } from "./draft-action.js";

interface SignedActionDataFields {
  error?: string;
  errors?: Record<string, string[]>;
  outcome?: DraftOutcome;
  values?: DraftFailure["values"];
}

type SignedActionData = SignedActionDataFields &
  Record<string, string | string[] | DraftOutcome | DraftFailure | undefined>;

export type SignedWrite =
  | { ok: true; outcome: DraftOutcome }
  | { ok: false; failure: DraftFailure };

type FailureField =
  | string
  | string[]
  | Record<string, string>
  | DraftFailure["values"]
  | undefined;

const isRecord = (value: unknown): value is Record<string, FailureField> =>
  typeof value === "object" && value !== null;

const isDraftFailure = (value: unknown): value is DraftFailure =>
  isRecord(value) &&
  typeof value.error === "string" &&
  (value.errors === undefined || isRecord(value.errors)) &&
  (value.values === undefined || isRecord(value.values));

export const sendSignedAction = async (
  body: FormData,
  action = "?/uploadSigned"
) => {
  const result: Settled<
    ActionResult<{ outcome: DraftOutcome }, SignedActionData>
  > = await settle(async () => {
    const response = await fetch(action, {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });

    return deserialize<{ outcome: DraftOutcome }, SignedActionData>(
      await response.text()
    );
  });

  if (!result.ok) {
    return {
      ok: false,
      failure: { error: "Could not send the signed report. Try again." },
    };
  }

  if (result.value.type === "success" && result.value.data) {
    return { ok: true, outcome: result.value.data.outcome };
  }

  if (result.value.type === "failure" && result.value.data !== undefined) {
    if (!isDraftFailure(result.value.data)) {
      return {
        ok: false,
        failure: { error: "Could not send the signed report. Try again." },
      };
    }

    return { ok: false, failure: result.value.data };
  }

  return {
    ok: false,
    failure: { error: "Could not send the signed report. Try again." },
  };
};
