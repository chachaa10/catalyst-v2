import { applyAction, deserialize } from "$app/forms";
import { z } from "zod";

import { settle } from "#lib/settle.ts";

const failureTextSchema = z
  .string()
  .optional()
  .transform((value) =>
    value !== undefined && value.trim().length > 0 ? value : undefined
  );

const failureSchema = z.object({
  error: failureTextSchema,
  message: failureTextSchema,
});

const resultSchema = z.discriminatedUnion("type", [
  z.object({
    data: z.unknown().optional(),
    location: z.string(),
    status: z.number(),
    type: z.literal("success"),
  }),
  z.object({
    data: z.unknown().optional(),
    location: z.string(),
    status: z.number(),
    type: z.literal("failure"),
  }),
  z.object({
    location: z.string(),
    status: z.number(),
    type: z.literal("redirect"),
  }),
  z.object({
    location: z.string().optional(),
    status: z.number().optional(),
    type: z.literal("error"),
  }),
]);

interface FailureData {
  readonly [key: string]: string | undefined;
  readonly error?: string;
  readonly message?: string;
}

export type AdminFailureData = FailureData;

export type AdminActionResult<T> =
  | { data: T; type: "success" }
  | { data: FailureData; type: "failure" }
  | { type: "error" }
  | { type: "redirect" };

export const postAdminAction = async <T>(
  action: string,
  values: Record<string, string>,
  parseSuccess?: z.ZodType<T>
) => {
  const body = new URLSearchParams(values);

  const sent = await settle(async () => {
    const response = await fetch(`?/${action}`, {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });

    return deserialize(await response.text());
  });

  const raw: unknown = sent.ok ? sent.value : null;
  const parsed = resultSchema.safeParse(raw);

  if (!parsed.success) {
    return { type: "error" };
  }

  const result = parsed.data;

  if (result.type === "success") {
    const success = (parseSuccess ?? z.custom<T>()).safeParse(result.data);

    return success.success
      ? { data: success.data, type: "success" }
      : { type: "error" };
  }

  if (result.type === "failure") {
    const failure = failureSchema.safeParse(result.data);

    return {
      data: failure.success ? failure.data : {},
      type: "failure",
    };
  }

  if (result.type === "redirect") {
    await applyAction({
      location: result.location,
      status: result.status,
      type: "redirect",
    });

    return { type: "redirect" };
  }

  return { type: "error" };
};

export const failureText = (data: FailureData, fallback: string) =>
  data.message ?? data.error ?? fallback;
