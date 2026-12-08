import { applyAction, deserialize } from "$app/forms";

import { settle } from "#lib/settle.ts";

export type FormValues = Record<string, string | boolean>;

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

export const unique = (messages: string[]) => [
  ...new Set(messages.filter(Boolean)),
];

const isAuthFormState = (value: unknown): value is AuthFormState =>
  typeof value === "object" && value !== null;

const decodeAction = (text: string) => deserialize(text);

type FormActionResult = ReturnType<typeof decodeAction>;

const isBooleanValue = (value: string | boolean): value is boolean =>
  typeof value === "boolean";

export const stateOf = (result: FormActionResult) => {
  if (result.type === "failure" || result.type === "success") {
    const data: unknown = result.data ?? null;

    return isAuthFormState(data) ? data : null;
  }

  return null;
};

type PostOutcome =
  | { readonly ok: true; readonly result: FormActionResult }
  | { readonly ok: false; readonly error: string };

export const postAction = async (action: string, values: FormValues) => {
  const body = new URLSearchParams();

  for (const [name, value] of Object.entries(values)) {
    body.set(name, isBooleanValue(value) ? String(value) : value);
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
    return {
      error: "The service is unavailable. Try again.",
      ok: false,
    } satisfies PostOutcome;
  }

  const result = sent.value;

  if (result.type === "error") {
    return {
      error: "The service is unavailable. Try again.",
      ok: false,
    } satisfies PostOutcome;
  }

  await applyAction(result);

  return { ok: true, result } satisfies PostOutcome;
};
