import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { readAdviserFile } from "#lib/server/ojt/adviser.server.js";
import { privateDownload } from "#lib/server/ojt/private-download.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";

import type { RequestHandler } from "./$types";

/**
 * Send one assigned student file to the adviser.
 * The core checks the adviser of record and writes the read audit row.
 */
export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await actorForRequest(locals.session, "adviser");

  const grant = await readAdviserFile({ actor, documentId: params.documentId });

  if (!grant.ok) {
    error(ojtFailureStatus(grant.failure), grant.failure.message);
  }

  return privateDownload(grant.value);
};
