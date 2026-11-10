import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

import { ENV } from "../env.server";

const BASE_URL = "https://opencode.ai/zen/go/v1";
const MODEL_ID = "deepseek-v4.1-flash";

/**
 * Chat model on OpenCode Go. The gateway needs a stable session ID for each
 * conversation to route requests and reuse the prompt cache.
 */
export const getChatModel = (sessionId: string) => {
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
  return provider(MODEL_ID);
};
