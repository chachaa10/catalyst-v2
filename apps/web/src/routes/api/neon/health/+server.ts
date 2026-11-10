import type { RequestHandler } from "@sveltejs/kit";

import { ENV } from "../../../../env.server";
import { db } from "../../../../services";

const startedAt = Date.now();

export const GET: RequestHandler = async () => {
  const rows = await db.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`;
  return Response.json({
    database: {
      branch: ENV.NEON_BRANCH_ID,
      latencyMs: Date.now() - startedAt,
    },
    ok: rows[0]?.ok === 1,
    services: {
      aiGateway: Boolean(
        ENV.NEON_AI_GATEWAY_BASE_URL && ENV.NEON_AI_GATEWAY_TOKEN
      ),
      auth: Boolean(ENV.NEON_AUTH_BASE_URL && ENV.NEON_AUTH_JWKS_URL),
      functions: Boolean(ENV.NEON_FUNCTION_HOST_SUFFIX),
      objectStorage: Boolean(ENV.AWS_ENDPOINT_URL_S3 && ENV.AWS_REGION),
      realtime: Boolean(ENV.NEON_REALTIME_URL && ENV.NEON_REALTIME_SECRET),
    },
  });
};
