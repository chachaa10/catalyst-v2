import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { privateDownload } from "#lib/server/ojt/private-download.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";
import { readTemplateFile } from "#lib/server/ojt/student.server.js";

import type { RequestHandler } from "./$types";

/**
 * Send one school template of the own section course.
 *
 * The core holds the PEF gate. Below the program target the PEF download
 * closes with the recorded minutes in the message.
 */
export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await actorForRequest(locals.session, "student");

  const grant = await readTemplateFile({ actor, kind: params.kind });

  if (!grant.ok) {
    error(ojtFailureStatus(grant.failure), grant.failure.message);
  }

  return privateDownload(grant.value);
};
