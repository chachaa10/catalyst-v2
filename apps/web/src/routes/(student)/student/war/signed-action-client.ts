/** Browser transport for the signed correction upload. */
import { deserialize } from "$app/forms";

import { settle } from "#lib/settle.ts";

import type { DraftFailure, DraftOutcome } from "./draft-action.js";

export type SignedWrite =
  | { ok: true; outcome: DraftOutcome }
  | { ok: false; failure: DraftFailure };

export const sendSignedAction = async (
  body: FormData,
  action = "?/uploadSigned"
): Promise<SignedWrite> => {
  const result = await settle(async () => {
    const response = await fetch(action, {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });
    return deserialize<{ outcome: DraftOutcome }, Record<string, unknown>>(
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
  if (result.value.type === "failure" && result.value.data) {
    return {
      ok: false,
      failure: result.value.data as unknown as DraftFailure,
    };
  }
  return {
    ok: false,
    failure: { error: "Could not send the signed report. Try again." },
  };
};
