import { applyAction, deserialize } from "$app/forms";
import type { ActionResult } from "$app/forms";

import { settle } from "#lib/settle.ts";

export type FormValues = Record<string, string | boolean>;

/** The form data shared by every public auth action result. */
export interface AuthFormState {
  error?: string;
  errors?: Record<string, string[] | undefined>;
  status?: string;
  values?: Record<string, string>;
  emailNotVerified?: boolean;
  accountCreated?: boolean;
  sent?: boolean;
  done?: boolean;
}

/** Keep one copy of each message. Client validators can repeat a rule. */
export const unique = (messages: string[]): string[] => [
  ...new Set(messages.filter(Boolean)),
];

/** Read the action data after `postAction` applied the result. */
export const stateOf = (result: ActionResult): AuthFormState | null => {
  if (result.type === "failure" || result.type === "success") {
    return (result.data ?? null) as AuthFormState | null;
  }
  return null;
};

export type PostOutcome =
  | { readonly ok: true; readonly result: ActionResult }
  | { readonly ok: false; readonly error: string };

/**
 * Submit a native form through a SvelteKit action.
 *
 * The form still posts to the action without JavaScript. With JavaScript,
 * TanStack Form calls this helper. The action result stays the source of
 * truth: `applyAction` carries success and failure data into the `form` prop
 * and follows a redirect from the action.
 */
export const postAction = async (
  action: string,
  values: FormValues
): Promise<PostOutcome> => {
  const body = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    body.set(name, typeof value === "boolean" ? String(value) : value);
  }

  const sent = await settle(async () => {
    const response = await fetch(`?/${action}`, {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });
    return deserialize(await response.text());
  });

  if (!sent.ok) {
    return { error: "The service is unavailable. Try again.", ok: false };
  }

  const result = sent.value;
  if (result.type === "error") {
    return { error: "The service is unavailable. Try again.", ok: false };
  }

  await applyAction(result);
  return { ok: true, result };
};
