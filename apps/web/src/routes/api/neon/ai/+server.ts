import type { RequestHandler } from "@sveltejs/kit";
import { generateText } from "ai";
import type { LanguageModel } from "ai";
import { Data, Effect } from "effect";
import { z } from "zod";

import { getGatewayModel } from "@/lib/neon.server";
import { runServerEffect } from "@/lib/server/effect-result.server";

interface AiBody {
  prompt?: string;
}

class GatewayRequestFailed extends Data.TaggedError("GatewayRequestFailed")<{
  cause: unknown;
}> {}

const gatewayErrorSchema = z.object({
  _tag: z.literal("GatewayRequestFailed"),
  cause: z.unknown(),
});

const languageModelSchema = z.object({
  doGenerate: z.function(),
  doStream: z.function(),
  modelId: z.string(),
  provider: z.string(),
  specificationVersion: z.literal("v3"),
});

const isLanguageModel = (value: unknown): value is LanguageModel =>
  languageModelSchema.safeParse(value).success;

const modelFactorySchema = z.function();

const readGatewayModel = () => {
  const parsedFactory = modelFactorySchema.safeParse(getGatewayModel);

  if (!parsedFactory.success) {
    throw new GatewayRequestFailed({
      cause: new Error("The gateway model is not available."),
    });
  }

  const model: unknown = parsedFactory.data();

  if (!isLanguageModel(model)) {
    throw new GatewayRequestFailed({
      cause: new Error("The gateway model is not available."),
    });
  }

  return model;
};

const isAiBody = (value: unknown): value is AiBody =>
  typeof value === "object" &&
  value !== null &&
  (!("prompt" in value) || typeof value.prompt === "string");

export const POST: RequestHandler = async ({ request }) => {
  const raw: unknown = await request.json().catch(() => ({}));
  const body: AiBody = isAiBody(raw) ? raw : {};
  const prompt = body.prompt?.trim() ?? "Reply with the single word: ready";

  const generated = await runServerEffect(
    Effect.tryPromise({
      catch: (cause) => new GatewayRequestFailed({ cause }),
      try: async () =>
        await generateText({ model: readGatewayModel(), prompt }),
    })
  );

  if (!generated.ok) {
    const rawError: unknown = generated.error;
    const parsedError = gatewayErrorSchema.safeParse(rawError);
    const cause = parsedError.success ? parsedError.data.cause : undefined;

    return Response.json(
      {
        error:
          cause instanceof Error ? cause.message : "Gateway request failed",
        ok: false,
      },
      { status: 502 }
    );
  }

  return Response.json({
    ok: true,
    text: generated.value.text,
    usage: generated.value.usage,
  });
};
