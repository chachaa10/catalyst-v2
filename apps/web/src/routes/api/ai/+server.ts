import { devToolsMiddleware } from "@ai-sdk/devtools";
import type { RequestHandler } from "@sveltejs/kit";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  wrapLanguageModel,
} from "ai";
import type { UIMessage } from "ai";
import { createAILogger, createEvlogIntegration } from "evlog/ai";

import { getChatModel } from "../../../lib/opencode.server";

const SESSION_ID = /^[A-Za-z0-9_-]{1,128}$/u;

const sessionIdFrom = (request: Request): string => {
  const value = request.headers.get("x-chat-session") ?? "";
  return SESSION_ID.test(value) ? value : crypto.randomUUID();
};

export const POST: RequestHandler = async ({ request, locals }) => {
  const { messages }: { messages: UIMessage[] } = await request.json();

  const ai = createAILogger(locals.log);

  const model = wrapLanguageModel({
    middleware: devToolsMiddleware(),
    model: getChatModel(sessionIdFrom(request)),
  });
  const result = streamText({
    messages: await convertToModelMessages(messages),
    model: ai.wrap(model),
    telemetry: {
      integrations: [createEvlogIntegration(ai)],
      isEnabled: true,
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
};
