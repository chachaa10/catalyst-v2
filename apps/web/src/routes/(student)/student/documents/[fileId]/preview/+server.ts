import { error } from "@sveltejs/kit";

import {
  inlinePrivatePreview,
  openLibraryFile,
} from "#lib/server/student/account/documents.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { RequestHandler } from "./$types";

const previewTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await requireStudent(locals);
  const result = await openLibraryFile({ actor, fileId: params.fileId });

  if (!result.ok) {
    error(result.status, result.message);
  }

  if (!previewTypes.has(result.value.declaredType)) {
    error(415, "Preview is not available for this file type.");
  }

  return await inlinePrivatePreview({
    contentType: result.value.declaredType,
    fileName: result.value.fileName,
    role: actor.role,
    storageKey: result.value.storageKey,
    userId: actor.userId,
  });
};
