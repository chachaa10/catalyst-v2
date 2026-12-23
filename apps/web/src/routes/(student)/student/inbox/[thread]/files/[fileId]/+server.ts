import { error } from "@sveltejs/kit";

import { privateDownload } from "#lib/server/ojt/private-download.server.ts";
import { openInboxAttachmentForStudent } from "#lib/server/student/communication/inbox.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await requireStudent(locals);

  const outcome = await openInboxAttachmentForStudent({
    actor,
    fileId: params.fileId,
    threadSlug: params.thread,
  });

  if (!outcome.ok) {
    error(outcome.status, outcome.message);
  }

  return await privateDownload({
    fileName: outcome.value.fileName,
    role: actor.role,
    storageKey: outcome.value.storageKey,
    userId: actor.userId,
  });
};
