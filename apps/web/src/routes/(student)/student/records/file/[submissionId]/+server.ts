import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { readNarrativeFile } from "#lib/server/ojt/gateway.server.js";

import type { RequestHandler } from "./$types";

const statusByCode: Record<string, number> = {
  CONFLICT: 409,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  UNAVAILABLE: 503,
  VALIDATION: 400,
};

/** Send one own Narrative Report file. The core checks the owner. */
export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await actorForRequest(locals.session, "student");

  const result = await readNarrativeFile({
    actor,
    submissionId: params.submissionId,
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
