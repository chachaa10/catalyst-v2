/**
 * The browser half of a Student form action.
 *
 * The form keeps its native `action` and `method`, so the same markup posts to
 * the SvelteKit action without JavaScript. With JavaScript, TanStack Form
 * calls this helper with the live form element. Reading FormData from that
 * element keeps hidden fields and file inputs on the wire.
 */
import { applyAction, deserialize } from "$app/forms";

import { settle } from "#lib/settle.ts";
import type { Settled } from "#lib/settle.ts";

export type FormActionResult =
  | { type: "success"; status: number; data: Record<string, unknown> | null }
  | { type: "failure"; status: number; data: Record<string, unknown> | null }
  | { type: "redirect"; status: number; location: string }
  | { type: "error"; status: number; error: Error };

export const postFormAction = (
  element: HTMLFormElement,
  action: string
): Promise<Settled<FormActionResult>> =>
  settle(async () => {
    const response = await fetch(action, {
      body: new FormData(element),
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });
    const result = deserialize(
      await response.text()
    ) as unknown as FormActionResult;
    if (result.type === "redirect") {
      // SvelteKit owns navigation. Do not leave the form to guess a URL.
      await applyAction(result);
    }
    return result;
  });

/** The data of a successful action, when it carries one. */
export const actionData = <T extends Record<string, unknown>>(
  result: FormActionResult
): T | null =>
  result.type === "success" && result.data ? (result.data as T) : null;

/** The data of a failed action, when it carries one. */
export const actionFailure = <T extends Record<string, unknown>>(
  result: FormActionResult
): T | null => (result.type === "failure" ? (result.data as T) : null);
