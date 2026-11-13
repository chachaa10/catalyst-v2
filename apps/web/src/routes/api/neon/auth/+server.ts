import type { RequestHandler } from "@sveltejs/kit";
import { Effect } from "effect";

import { verifyNeonAuthToken } from "../../../../lib/neon.server";
import { runServerEffect } from "../../../../lib/server/effect-result.server";

interface AuthBody {
  token?: string;
}

const bearerToken = (request: Request): string | undefined => {
  const header = request.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  return undefined;
};

export const POST: RequestHandler = async ({ request }) => {
  const body = (await request.json().catch(() => ({}))) as AuthBody;
  const token = bearerToken(request) ?? body.token;
  if (!token) {
    return Response.json({ error: "Missing bearer token" }, { status: 401 });
  }

  const verified = await runServerEffect(
    Effect.tryPromise({
      catch: (error) => error,
      try: () => verifyNeonAuthToken(token),
    })
  );

  if (!verified.ok) {
    return Response.json(
      {
        error:
          verified.error instanceof Error
            ? verified.error.message
            : "Invalid token",
        ok: false,
      },
      { status: 401 }
    );
  }

  const claims = verified.value;
  return Response.json({
    claims: {
      email: claims.email,
      expiresAt: claims.exp,
      issuer: claims.iss,
      subject: claims.sub,
    },
    ok: true,
  });
};
