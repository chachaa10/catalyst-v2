/** The signed upload action transport and its cache policy. */
import { deserialize } from "$app/forms";
import type { QueryClient } from "@tanstack/svelte-query";

import type { WarWeekRow } from "#lib/ojt/views.js";
import { settle } from "#lib/settle.ts";

import type { StudentScope } from "../week-data.js";
import { weekQueryKey } from "../week-data.js";

export interface UploadFailure {
  error: string;
  errors?: Record<string, string[]>;
  values?: Record<string, string>;
}

export type UploadWrite =
  | { ok: true; location: string; unchanged: boolean }
  | { ok: false; failure: UploadFailure };

export const sendUpload = async (body: FormData): Promise<UploadWrite> => {
  const response = await fetch("?/submit", {
    body,
    headers: { accept: "application/json", "x-sveltekit-action": "true" },
    method: "POST",
  });
  const result = deserialize<Record<string, never>, Record<string, unknown>>(
    await response.text()
  );
  if (result.type === "redirect") {
    return { ok: true, location: result.location, unchanged: false };
  }
  if (result.type === "failure" && result.data) {
    return { ok: false, failure: result.data as unknown as UploadFailure };
  }
  return {
    ok: false,
    failure: { error: "Could not send the signed report. Try again." },
  };
};

/**
 * The file stays private until the server accepts it, so there is no
 * optimistic row. A fresh send refreshes the cached weeks. A retry of a week
 * already in review changes nothing and leaves the cache alone.
 */
export const submitUpload = async (
  client: QueryClient,
  scope: StudentScope,
  weeks: WarWeekRow[],
  body: FormData
): Promise<UploadWrite> => {
  const weekStart = String(body.get("weekStart") ?? "");
  const unchanged = weeks.some(
    (week) => week.weekStart === weekStart && week.status === "in_review"
  );
  const result = await settle(() => sendUpload(body));
  if (!result.ok) {
    return {
      ok: false,
      failure: { error: "Could not confirm the upload. Try again." },
    };
  }
  if (result.value.ok && !unchanged) {
    void client.invalidateQueries({
      exact: true,
      queryKey: weekQueryKey(scope),
    });
  }
  return result.value;
};
