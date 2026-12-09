import { dev } from "$app/env";
import { devToolsMiddleware } from "@ai-sdk/devtools";
import type { RequestHandler } from "@sveltejs/kit";
import {
  APICallError,
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  wrapLanguageModel,
} from "ai";
import type {
  ModelMessage,
  UIMessage,
  UIMessageChunk,
  UIMessageStreamWriter,
} from "ai";
import { Effect } from "effect";
import type { RequestLogger } from "evlog";
import { createAILogger, createEvlogIntegration } from "evlog/ai";
import { z } from "zod";

import { CHAT_MODEL_IDS, getChatModel } from "@/lib/opencode.server";
import { runServerEffect } from "@/lib/server/effect-result.server";
import { settle } from "@/lib/settle.js";

const SESSION_ID = /^[A-Za-z0-9_-]{1,128}$/u;

const messageRoles = ["system", "user", "assistant"] as const;

type JsonRecord = Record<string, z.infer<ReturnType<typeof z.json>>>;

const isRecord = (value: unknown): value is JsonRecord =>
  z.record(z.string(), z.json()).safeParse(value).success;

const isUIMessage = (value: unknown): value is UIMessage =>
  isRecord(value) &&
  typeof value["id"] === "string" &&
  Array.isArray(value["parts"]) &&
  messageRoles.some((role) => role === value["role"]);

const isUIMessageArray = (value: unknown): value is UIMessage[] =>
  Array.isArray(value) && value.every(isUIMessage);

const sessionIdFrom = (request: Request) => {
  const value = request.headers.get("x-chat-session") ?? "";

  return SESSION_ID.test(value) ? value : crypto.randomUUID();
};

const toError = (cause: unknown) =>
  cause instanceof Error ? cause : new Error(String(cause));

const apiCallDetail = (error: Error) => {
  if (!APICallError.isInstance(error)) {
    return null;
  }

  const status = error.statusCode ?? "unknown";
  const body = (error.responseBody ?? "").slice(0, 500);

  return body === ""
    ? `${error.message} (HTTP ${status})`
    : `${error.message} (HTTP ${status}): ${body}`;
};

const errorDetail = (error: Error) => {
  const detail = apiCallDetail(error);

  return detail ?? error.message;
};

const logFailure = (log: RequestLogger, action: string, error: Error) => {
  const detail = errorDetail(error);
  log.setLevel("error");
  log.set({ aiFailure: { action, detail } });
  log.error(error);
};

const readMessages = async (request: Request) => {
  const body: unknown = await request.json().catch(() => null);

  if (!isRecord(body)) {
    return null;
  }

  return isUIMessageArray(body["messages"]) ? body["messages"] : null;
};

const streamModel = (
  modelId: string,
  sessionId: string,
  messages: ModelMessage[],
  log: RequestLogger
) => {
  const ai = createAILogger(log);
  const baseModel = getChatModel(sessionId, modelId);

  const model = dev
    ? wrapLanguageModel({
        middleware: devToolsMiddleware(),
        model: baseModel,
      })
    : baseModel;

  const result = streamText({
    maxRetries: 0,
    messages,
    model: ai.wrap(model),
    onError: ({ error }) => {
      log.set({ aiAttempt: { detail: errorDetail(toError(error)), modelId } });
    },
    telemetry: {
      integrations: [createEvlogIntegration(ai)],
      isEnabled: true,
    },
  });

  return toUIMessageStream({
    onError: (error) => errorDetail(toError(error)),
    stream: result.stream,
  });
};

interface Attempt {
  readonly committed: boolean;
  readonly error: string | null;
}

const emitChunk = (
  chunk: UIMessageChunk,
  buffered: UIMessageChunk[],
  writer: UIMessageStreamWriter
) => {
  if (chunk.type === "error") {
    return chunk.errorText;
  }

  if (chunk.type === "start" || chunk.type === "start-step") {
    buffered.push(chunk);

    return null;
  }

  for (const pending of buffered) {
    writer.write(pending);
  }

  buffered.length = 0;
  writer.write(chunk);

  return null;
};

const reportAttempt = (
  attempt: Attempt,
  log: RequestLogger,
  writer: UIMessageStreamWriter
) => {
  if (!attempt.committed) {
    return false;
  }

  if (attempt.error !== null) {
    logFailure(log, "ai.stream", new Error(attempt.error));
    writer.write({ errorText: attempt.error, type: "error" });
  }

  return true;
};

const attemptModel = async (
  modelId: string,
  sessionId: string,
  messages: ModelMessage[],
  log: RequestLogger,
  writer: UIMessageStreamWriter
) => {
  let committed = false;

  const pumped = await settle(async () => {
    const buffered: UIMessageChunk[] = [];

    for await (const chunk of streamModel(modelId, sessionId, messages, log)) {
      if (committed) {
        writer.write(chunk);
        continue;
      }

      const error = emitChunk(chunk, buffered, writer);

      if (error !== null) {
        return { committed: false, error };
      }

      if (chunk.type !== "start" && chunk.type !== "start-step") {
        committed = true;
      }
    }

    return null;
  });

  if (!pumped.ok) {
    return { committed, error: errorDetail(toError(pumped.error)) };
  }

  if (pumped.value !== null) {
    return pumped.value;
  }

  return committed
    ? { committed: true, error: null }
    : { committed: false, error: "The model returned no answer." };
};

export const POST: RequestHandler = async ({ request, locals }) => {
  const messages = await readMessages(request);

  if (messages === null) {
    return Response.json(
      { error: "Request body must contain a messages array." },
      { status: 400 }
    );
  }

  const prepared = await settle(async () => {
    const modelMessages = await convertToModelMessages(messages);
    const sessionId = sessionIdFrom(request);

    const stream = createUIMessageStream({
      execute: async ({ writer }) => {
        const program = Effect.gen(function* runChat() {
          let lastError = "All chat models are unavailable.";

          for (const modelId of CHAT_MODEL_IDS) {
            const attempt = yield* Effect.promise(
              async () =>
                await attemptModel(
                  modelId,
                  sessionId,
                  modelMessages,
                  locals.log,
                  writer
                )
            );

            if (reportAttempt(attempt, locals.log, writer)) {
              return;
            }

            lastError = attempt.error ?? lastError;
          }

          logFailure(locals.log, "ai.models", new Error(lastError));
          writer.write({ errorText: lastError, type: "error" });
        });

        const ran = await runServerEffect(program);

        if (!ran.ok) {
          logFailure(locals.log, "ai.program", toError(ran.error));
          writer.write({
            errorText: errorDetail(toError(ran.error)),
            type: "error",
          });
        }
      },
    });

    return createUIMessageStreamResponse({ stream });
  });

  if (!prepared.ok) {
    logFailure(locals.log, "ai.request", toError(prepared.error));

    return Response.json(
      { error: errorDetail(toError(prepared.error)) },
      { status: 500 }
    );
  }

  return prepared.value;
};
