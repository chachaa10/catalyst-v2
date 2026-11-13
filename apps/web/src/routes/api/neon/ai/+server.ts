import type { RequestHandler } from "@sveltejs/kit";
import { generateText } from "ai";
import { Effect } from "effect";

import { getGatewayModel } from "../../../../lib/neon.server";
import { runServerEffect } from "../../../../lib/server/effect-result.server";

interface AiBody {
  prompt?: string;
}

export const POST: RequestHandler = async ({ request }) => {
  const body = (await request.json().catch(() => ({}))) as AiBody;
  const prompt = body.prompt?.trim() ?? "Reply with the single word: ready";

  const generated = await runServerEffect(
    Effect.tryPromise({
      catch: (error) => error,
      try: () => generateText({ model: getGatewayModel(), prompt }),
    })
  );

  if (!generated.ok) {
    return Response.json(
      {
        error:
          generated.error instanceof Error
            ? generated.error.message
            : "Gateway request failed",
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
