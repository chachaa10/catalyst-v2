import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

import { ENV } from "../env.server";

const BASE_URL = "https://opencode.ai/zen/go/v1";

/**
 * Chat models in fallback order. The first model answers normally. A second
 * model answers when the first is unavailable.
 */
export const CHAT_MODEL_IDS = [
  "deepseek-v4.1-flash",
  "muse-spark-1.3-contributor",
] as const;

/**
 * Chat model on OpenCode Go. The gateway needs a stable session ID for each
 * conversation to route requests and reuse the prompt cache.
 */
export const getChatModel = (
  sessionId: string,
  modelId: string = CHAT_MODEL_IDS[0]
) => {
  const apiKey = ENV.OPENCODE_GO_API_KEY;
  if (!apiKey) {
    throw new Error("OPENCODE_GO_API_KEY is not set");
  }
  const provider = createOpenAICompatible({
    apiKey,
    baseURL: BASE_URL,
    headers: {
      "user-agent": "catalyst-v2/1.0",
      "x-opencode-session": sessionId,
    },
    name: "opencode-go",
  });
  return provider(modelId);
};
