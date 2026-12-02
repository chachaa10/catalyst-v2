/**
 * The action transport for the Admin forms in this migration slice.
 *
 * A TanStack form posts to a named SvelteKit action without an enhanced-form
 * navigation. The native POST stays on the form, so the same action still
 * renders server feedback when JavaScript is off.
 */
import { applyAction, deserialize } from "$app/forms";

import { settle } from "#lib/settle.ts";

export type AdminActionResult<T> =
  | { data: T; type: "success" }
  | { data: Record<string, unknown>; type: "failure" }
  | { type: "error" }
  | { type: "redirect" };

export const postAdminAction = async <T extends Record<string, unknown>>(
  action: string,
  values: Record<string, string>
): Promise<AdminActionResult<T>> => {
  const body = new URLSearchParams(values);
  const sent = await settle(async () => {
    const response = await fetch(`?/${action}`, {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });
    return deserialize<T, Record<string, unknown>>(await response.text());
  });
  if (!sent.ok) {
    return { type: "error" };
  }
  const result = sent.value;
  if (result.type === "success" && result.data) {
    return { data: result.data, type: "success" };
  }
  if (result.type === "failure" && result.data) {
    return { data: result.data, type: "failure" };
  }
  if (result.type === "redirect") {
    await applyAction(result);
    return { type: "redirect" };
  }
  return { type: "error" };
};

/** Read one error sentence from an action failure body. */
export const failureText = (
  data: Record<string, unknown>,
  fallback: string
): string => {
  const text = data["message"] ?? data["error"];
  return typeof text === "string" && text.trim().length > 0 ? text : fallback;
};
