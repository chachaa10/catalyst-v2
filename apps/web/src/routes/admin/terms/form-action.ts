import { applyAction, deserialize } from "$app/forms";
import { z } from "zod";

import { settle } from "#lib/settle.ts";

export type ActionValue = string | number | boolean | bigint | null | undefined;

export type ActionValues = Record<string, ActionValue | ActionValue[]>;

export interface ActionData {
  readonly batch?: unknown;
  readonly error?: string;
  readonly message?: string;
  readonly outcome?: unknown;
  readonly unchanged?: boolean;
}

type RuntimeValue = z.input<typeof runtimeValueSchema>;

const runtimeValueSchema = z.union([
  z.string(),
  z.number(),
  z.bigint(),
  z.boolean(),
  z.null(),
  z.undefined(),
  z.array(z.union([z.string(), z.number(), z.boolean(), z.bigint()])),
]);

const scalarSchema = z.union([z.string(), z.number(), z.bigint(), z.boolean()]);

const scalarText = (value: RuntimeValue) => {
  const parsed = scalarSchema.safeParse(value);

  return parsed.success ? String(parsed.data) : "";
};

const messageEntrySchema = z.union([
  z.string(),
  z.looseObject({ message: runtimeValueSchema }),
]);

const messageEntriesSchema = z.array(messageEntrySchema);

export const fieldMessages = (errors: RuntimeValue) => {
  const parsed = messageEntriesSchema.safeParse(errors);

  if (!parsed.success) {
    return [];
  }

  return parsed.data.flatMap((entry) => {
    const textSchema = z.string().safeParse(entry);

    const text = textSchema.success
      ? textSchema.data
      : scalarText(
          z.object({ message: runtimeValueSchema }).parse(entry).message
        );

    return text === "" ? [] : [text];
  });
};

const appendEntries = (body: URLSearchParams, values: ActionValues) => {
  const entries: readonly (readonly [string, unknown])[] =
    Object.entries(values);

  for (const [key, value] of entries) {
    if (value === null || value === undefined) {
      continue;
    }

    if (Array.isArray(value)) {
      const items = z.array(runtimeValueSchema).safeParse(value);

      if (items.success) {
        for (const item of items.data) {
          body.append(key, scalarText(item));
        }
      }

      continue;
    }

    body.set(key, scalarText(runtimeValueSchema.parse(value)));
  }
};

export const postAction = async (
  action: string,
  values: ActionValues,
  apply = false
) => {
  const body = new URLSearchParams();

  appendEntries(body, values);

  const sent = await settle(async () => {
    const response = await fetch(action, {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });

    return deserialize(await response.text());
  });

  if (!sent.ok) {
    return null;
  }

  if (sent.value.type === "redirect" || apply) {
    await applyAction(sent.value);
  }

  return sent.value;
};
