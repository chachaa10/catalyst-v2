import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { readEvidenceFile } from "#lib/server/ojt/auditor.server.js";
import { privateDownload } from "#lib/server/ojt/private-download.server.js";
import { requireOjt } from "#lib/server/ojt/result.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await actorForRequest(locals.session, "auditor");

  const document = requireOjt(
    await readEvidenceFile({
      actor,
      caseId: params.id,
      documentId: params.documentId,
    })
  );

  return await privateDownload(document);
};
