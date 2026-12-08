import { deserialize } from "$app/forms";
import type { QueryClient } from "@tanstack/svelte-query";
import { z } from "zod";

import type { WarWeekRow } from "#lib/ojt/views.js";
import { settle } from "#lib/settle.ts";
import type { StudentScope } from "@/routes/(student)/student/war/week-data.js";
import { weekQueryKey } from "@/routes/(student)/student/war/week-data.js";

export interface UploadFailure {
  error: string;
  errors?: Record<string, string[]>;
  values?: Record<string, string>;
}

type UploadWrite =
  | { ok: true; location: string; unchanged: boolean }
  | { ok: false; failure: UploadFailure };

type UploadActionValue =
  | boolean
  | number
  | string
  | null
  | undefined
  | Record<string, string | string[]>;

type UploadActionData = Record<string, UploadActionValue>;

const uploadFailureSchema = z.object({
  error: z.string(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
  values: z.record(z.string(), z.string()).optional(),
});

const sendUpload = async (body: FormData) => {
  const response = await fetch("?/submit", {
    body,
    headers: { accept: "application/json", "x-sveltekit-action": "true" },
    method: "POST",
  });

  const result = deserialize<Record<string, never>, UploadActionData>(
    await response.text()
  );

  if (result.type === "redirect") {
    return {
      ok: true,
      location: result.location,
      unchanged: false,
    } satisfies UploadWrite;
  }

  if (result.type === "failure" && result.data !== undefined) {
    const parsed = uploadFailureSchema.safeParse(result.data);

    if (!parsed.success) {
      return {
        ok: false,
        failure: { error: "Could not send the signed report. Try again." },
      } satisfies UploadWrite;
    }

    const failure: UploadFailure = { error: parsed.data.error };

    if (parsed.data.errors !== undefined) {
      failure.errors = parsed.data.errors;
    }

    if (parsed.data.values !== undefined) {
      failure.values = parsed.data.values;
    }

    return { ok: false, failure } satisfies UploadWrite;
  }

  return {
    ok: false,
    failure: { error: "Could not send the signed report. Try again." },
  } satisfies UploadWrite;
};

export const submitUpload = async (
  client: QueryClient,
  scope: StudentScope,
  weeks: WarWeekRow[],
  body: FormData
) => {
  const postedWeekStart = z.string().safeParse(body.get("weekStart"));
  const weekStart = postedWeekStart.success ? postedWeekStart.data : "";

  const unchanged = weeks.some(
    (week) => week.weekStart === weekStart && week.status === "in_review"
  );

  const result = await settle(async () => await sendUpload(body));

  if (!result.ok) {
    return {
      ok: false,
      failure: { error: "Could not confirm the upload. Try again." },
    } satisfies UploadWrite;
  }

  if (result.value.ok && !unchanged) {
    void client.invalidateQueries({
      exact: true,
      queryKey: weekQueryKey(scope),
    });
  }

  return result.value satisfies UploadWrite;
};
