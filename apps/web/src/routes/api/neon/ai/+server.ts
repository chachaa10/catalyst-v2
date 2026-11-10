import type { RequestHandler } from "@sveltejs/kit";
import { generateText } from "ai";

import { getGatewayModel } from "../../../../lib/neon.server";

interface AiBody {
  prompt?: string;
}

export const POST: RequestHandler = async ({ request }) => {
  const body = (await request.json().catch(() => ({}))) as AiBody;
  const prompt = body.prompt?.trim() ?? "Reply with the single word: ready";

  try {
    const result = await generateText({ model: getGatewayModel(), prompt });
    return Response.json({
      ok: true,
      text: result.text,
      usage: result.usage,
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "Gateway request failed",
        ok: false,
      },
      { status: 502 }
    );
  }
};
