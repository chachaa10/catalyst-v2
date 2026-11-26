import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { readWarFile } from "#lib/server/ojt/gateway.server.js";

import type { RequestHandler } from "./$types";

const statusByCode: Record<string, number> = {
  CONFLICT: 409,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  UNAVAILABLE: 503,
  VALIDATION: 400,
};

/**
 * Send the signed WAR PDF as a download. The core checks the record scope and
 * logs the read. The file never shows inline.
 */
export const GET: RequestHandler = async ({ locals, params, url }) => {
  const actor = await actorForRequest(locals.session, "student");

  const result = await readWarFile({
    actor,
    reportId: params.id,
    submissionId: url.searchParams.get("submission") ?? "",
  });

  if (!result.ok) {
    error(statusByCode[result.failure.code] ?? 500, result.failure.message);
  }

  const body = new Uint8Array(result.value.bytes);

  return new Response(body.buffer as ArrayBuffer, {
    headers: {
      "Content-Disposition": `attachment; filename="${encodeURIComponent(result.value.fileName)}"`,
      "Content-Length": String(body.byteLength),
      "Content-Type": result.value.contentType,
    },
  });
};
