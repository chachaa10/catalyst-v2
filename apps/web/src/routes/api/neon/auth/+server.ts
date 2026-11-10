import type { RequestHandler } from "@sveltejs/kit";

import { verifyNeonAuthToken } from "../../../../lib/neon.server";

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

  try {
    const claims = await verifyNeonAuthToken(token);
    return Response.json({
      claims: {
        email: claims.email,
        expiresAt: claims.exp,
        issuer: claims.iss,
        subject: claims.sub,
      },
      ok: true,
    });
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Invalid token",
        ok: false,
      },
      { status: 401 }
    );
  }
};
