import { applyAction, deserialize } from "$app/forms";
import { z } from "zod";

import { settle } from "#lib/settle.ts";

export type ActionValue = string | string[] | null | undefined;

export type ActionData = Record<string, ActionValue>;

export type FormActionResult =
  | { type: "success"; status: number; data: ActionData | null }
  | { type: "failure"; status: number; data: ActionData | null }
  | { type: "redirect"; status: number; location: string }
  | { type: "error"; status: number; error: Error };

const actionErrorSchema = z.object({ message: z.string() });

const errorMessageOf = (cause: unknown) => {
  if (cause instanceof Error) {
    return cause.message;
  }

  const parsed = actionErrorSchema.safeParse(cause);

  return parsed.success ? parsed.data.message : "The action failed.";
};

export const postFormAction = async (
  element: HTMLFormElement,
  action: string
) =>
  await settle<FormActionResult>(async () => {
    const response = await fetch(action, {
      body: new FormData(element),
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });

    const sent = deserialize<ActionData, ActionData>(await response.text());

    if (sent.type === "redirect") {
      await applyAction(sent);

      return { type: "redirect", status: sent.status, location: sent.location };
    }

    if (sent.type === "error") {
      return {
        type: "error",
        status: sent.status ?? 500,
        error: new Error(errorMessageOf(sent.error)),
      };
    }

    return {
      type: sent.type,
      status: sent.status,
      data: sent.data ?? null,
    };
  });

export const actionData = (result: FormActionResult) =>
  result.type === "success" ? result.data : null;

export const actionFailure = (result: FormActionResult) =>
  result.type === "failure" ? result.data : null;
