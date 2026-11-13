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

import { CHAT_MODEL_IDS, getChatModel } from "../../../lib/opencode.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import { settle } from "../../../lib/settle.ts";

const SESSION_ID = /^[A-Za-z0-9_-]{1,128}$/u;

const sessionIdFrom = (request: Request): string => {
  const value = request.headers.get("x-chat-session") ?? "";
  return SESSION_ID.test(value) ? value : crypto.randomUUID();
};

const errorDetail = (error: unknown): string => {
  if (APICallError.isInstance(error)) {
    const status = error.statusCode ?? "unknown";
    const body = (error.responseBody ?? "").slice(0, 500);
    return body === ""
      ? `${error.message} (HTTP ${status})`
      : `${error.message} (HTTP ${status}): ${body}`;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
};

const logFailure = (
  log: RequestLogger,
  action: string,
  error: unknown
): void => {
  const detail = errorDetail(error);
  log.setLevel("error");
  log.set({ aiFailure: { action, detail } });
  log.error(error instanceof Error ? error : new Error(detail));
};

const readMessages = async (request: Request): Promise<UIMessage[] | null> => {
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const { messages } = body as { messages?: unknown };
  return Array.isArray(messages) ? (messages as UIMessage[]) : null;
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
      log.set({ aiAttempt: { detail: errorDetail(error), modelId } });
    },
    telemetry: {
      integrations: [createEvlogIntegration(ai)],
      isEnabled: true,
    },
  });
  return toUIMessageStream({
    onError: (error) => errorDetail(error),
    stream: result.stream,
  });
};

interface Attempt {
  readonly committed: boolean;
  readonly error: string | null;
}

const attemptModel = async (
  modelId: string,
  sessionId: string,
  messages: ModelMessage[],
  log: RequestLogger,
  writer: UIMessageStreamWriter
): Promise<Attempt> => {
  let committed = false;
  const pumped = await settle(async (): Promise<Attempt | null> => {
    const buffered: UIMessageChunk[] = [];
    for await (const chunk of streamModel(modelId, sessionId, messages, log)) {
      if (!committed) {
        if (chunk.type === "error") {
          return { committed: false, error: chunk.errorText };
        }
        if (chunk.type === "start" || chunk.type === "start-step") {
          buffered.push(chunk);
          continue;
        }
        for (const pending of buffered) {
          writer.write(pending);
        }
        committed = true;
      }
      writer.write(chunk);
    }
    return null;
  });

  if (!pumped.ok) {
    return { committed, error: errorDetail(pumped.error) };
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
            const attempt = yield* Effect.promise(() =>
              attemptModel(
                modelId,
                sessionId,
                modelMessages,
                locals.log,
                writer
              )
            );
            if (attempt.committed) {
              if (attempt.error !== null) {
                logFailure(locals.log, "ai.stream", new Error(attempt.error));
                writer.write({ errorText: attempt.error, type: "error" });
              }
              return;
            }
            lastError = attempt.error ?? lastError;
          }
          logFailure(locals.log, "ai.models", new Error(lastError));
          writer.write({ errorText: lastError, type: "error" });
        });
        const ran = await runServerEffect(program);
        if (!ran.ok) {
          logFailure(locals.log, "ai.program", ran.error);
          writer.write({ errorText: errorDetail(ran.error), type: "error" });
        }
      },
    });
    return createUIMessageStreamResponse({ stream });
  });

  if (!prepared.ok) {
    logFailure(locals.log, "ai.request", prepared.error);
    return Response.json(
      { error: errorDetail(prepared.error) },
      { status: 500 }
    );
  }

  return prepared.value;
};
