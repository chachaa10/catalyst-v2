import { openPrivateFile } from "@catalyst-v2/core/documents";
import { error } from "@sveltejs/kit";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { privateDownload } from "#lib/server/ojt/private-download.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await requireStudent(locals);

  const result = await runServerEffect(
    openPrivateFile({ actor, documentId: params.documentId })
  );

  if (!result.ok) {
    error(404, "The file is not available.");
  }

  return await privateDownload({
    fileName: result.value.fileName,
    role: actor.role,
    storageKey: result.value.storageKey,
    userId: actor.userId,
  });
};
