import type { RequestHandler } from "@sveltejs/kit";

import { ENV } from "../../../../env.server";
import { db } from "../../../../services";

export const GET: RequestHandler = async () => {
  const startedAt = Date.now();
  const rows = await db.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`;
  const latencyMs = Date.now() - startedAt;

  return Response.json({
    database: {
      branch: ENV.NEON_BRANCH_ID,
      latencyMs,
    },
    ok: rows[0]?.ok === 1,
    services: {
      aiGateway: Boolean(
        ENV.NEON_AI_GATEWAY_BASE_URL && ENV.NEON_AI_GATEWAY_TOKEN
      ),
      functions: Boolean(ENV.NEON_FUNCTION_HOST_SUFFIX),
      objectStorage: Boolean(ENV.AWS_ENDPOINT_URL_S3 && ENV.AWS_REGION),
      realtime: Boolean(ENV.NEON_REALTIME_URL && ENV.NEON_REALTIME_SECRET),
    },
  });
};
