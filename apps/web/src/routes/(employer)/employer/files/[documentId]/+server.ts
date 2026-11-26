import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { readEmployerFile } from "#lib/server/ojt/employer.server.js";
import { privateDownload } from "#lib/server/ojt/private-download.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";

import type { RequestHandler } from "./$types";

/**
 * Send one private file of the company: the registration evidence, or an
 * applicant resume or endorsement of the own company with a live consent.
 *
 * The core decides what this account may open, and it writes the read audit
 * row. The route never builds a storage URL and never shows the file inline.
 */
export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await actorForRequest(locals.session, "employer");

  const grant = await readEmployerFile({
    actor,
    documentId: params.documentId,
  });

  if (!grant.ok) {
    error(ojtFailureStatus(grant.failure), grant.failure.message);
  }

  return privateDownload(grant.value);
};
