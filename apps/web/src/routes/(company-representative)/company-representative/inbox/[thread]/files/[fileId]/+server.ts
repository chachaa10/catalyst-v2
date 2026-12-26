import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.ts";
import { privateDownload } from "#lib/server/ojt/private-download.server.ts";
import { openInboxAttachmentForActor } from "#lib/server/student/communication/inbox.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await actorForRequest(locals.session, "company_representative");

  const outcome = await openInboxAttachmentForActor({
    actor,
    fileId: params.fileId,
    threadSlug: params.thread,
  });

  if (!outcome.ok) {
    error(outcome.status, outcome.message);
  }

  return privateDownload({
    fileName: outcome.value.fileName,
    role: actor.role,
    storageKey: outcome.value.storageKey,
    userId: actor.userId,
  });
};
