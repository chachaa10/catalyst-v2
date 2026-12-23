import { error } from "@sveltejs/kit";

import { privateDownload } from "#lib/server/ojt/private-download.server.ts";
import { openPhotoFile } from "#lib/server/student/account/profile.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await requireStudent(locals);
  const result = await openPhotoFile({ actor, fileSlug: params.fileId });

  if (!result.ok) {
    error(result.status, result.message);
  }

  return await privateDownload({
    contentType: result.value.mimeType,
    fileName: result.value.fileName,
    inline: true,
    role: actor.role,
    storageKey: result.value.storageKey,
    userId: actor.userId,
  });
};
