import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { privateDownload } from "#lib/server/ojt/private-download.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";
import { readOwnFile } from "#lib/server/ojt/student.server.js";

import type { RequestHandler } from "./$types";

/**
 * Send one own private file.
 *
 * The core checks the record scope, writes the read audit row, and returns a
 * store grant. The web layer signs a short link. This route never builds a
 * storage URL and never shows the file inline.
 */
export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await actorForRequest(locals.session, "student");

  const grant = await readOwnFile({ actor, documentId: params.documentId });

  if (!grant.ok) {
    error(ojtFailureStatus(grant.failure), grant.failure.message);
  }

  return privateDownload(grant.value);
};
