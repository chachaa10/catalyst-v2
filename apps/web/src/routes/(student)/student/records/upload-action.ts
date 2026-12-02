/** Browser transport for the Narrative Report upload. */
import { deserialize } from "$app/forms";

import { settle } from "#lib/settle.ts";

export interface RecordsFailure {
  error: string;
}

export type RecordsWrite =
  | { ok: true; notice: string }
  | { ok: false; failure: RecordsFailure };

export const sendRecordUpload = async (
  body: FormData
): Promise<RecordsWrite> => {
  const result = await settle(async () => {
    const response = await fetch("?/upload", {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });
    return deserialize<{ notice: string }, Record<string, unknown>>(
      await response.text()
    );
  });
  if (!result.ok) {
    return {
      ok: false,
      failure: { error: "Could not send the report. Try again." },
    };
  }
  if (result.value.type === "success" && result.value.data) {
    return { ok: true, notice: result.value.data.notice };
  }
  if (result.value.type === "failure" && result.value.data) {
    return {
      ok: false,
      failure: result.value.data as unknown as RecordsFailure,
    };
  }
  return {
    ok: false,
    failure: { error: "Could not send the report. Try again." },
  };
};
