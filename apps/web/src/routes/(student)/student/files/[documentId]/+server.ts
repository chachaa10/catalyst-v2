import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { privateDownload } from "#lib/server/ojt/private-download.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";
import { readOwnFile } from "#lib/server/ojt/student.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await actorForRequest(locals.session, "student");

  const grant = await readOwnFile({ actor, documentId: params.documentId });

  if ("failure" in grant) {
    error(ojtFailureStatus(grant.failure), grant.failure.message);
  }

  return await privateDownload(grant.value);
};
