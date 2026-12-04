import { deserialize } from "$app/forms";
import { z } from "zod";

import { settle } from "#lib/settle.ts";

export interface RecordsFailure {
  error: string;
}

export type RecordsWrite =
  | { ok: true; notice: string }
  | { ok: false; failure: RecordsFailure };

const actionResultSchema = z.object({
  data: z.unknown().optional(),
  type: z.enum(["success", "failure", "error"]),
});

const successSchema = z.object({ notice: z.string() });
const failureSchema = z.object({ error: z.string() });

export const sendRecordUpload = async (body: FormData) => {
  const result = await settle(async () => {
    const response = await fetch("?/upload", {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });

    const decoded: unknown = deserialize(await response.text());

    return actionResultSchema.safeParse(decoded);
  });

  if (!result.ok || !result.value.success) {
    return {
      ok: false,
      failure: { error: "Could not send the report. Try again." },
    } satisfies RecordsWrite;
  }

  const success = successSchema.safeParse(result.value.data.data);

  if (result.value.data.type === "success" && success.success) {
    return { ok: true, notice: success.data.notice } satisfies RecordsWrite;
  }

  const failure = failureSchema.safeParse(result.value.data.data);

  if (result.value.data.type === "failure" && failure.success) {
    return {
      ok: false,
      failure: failure.data,
    } satisfies RecordsWrite;
  }

  return {
    ok: false,
    failure: { error: "Could not send the report. Try again." },
  } satisfies RecordsWrite;
};
