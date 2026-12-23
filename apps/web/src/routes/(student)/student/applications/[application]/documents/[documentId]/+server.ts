import { getStudentApplicationDocument } from "@catalyst-v2/core/applications";
import { error } from "@sveltejs/kit";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { privateFileDownload } from "#lib/server/student/recruitment/shared/download.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await requireStudent(locals);

  const result = await runServerEffect(
    getStudentApplicationDocument({
      actor,
      applicationId: params.application,
      documentId: params.documentId,
    })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND") {
      error(404, "Document not found.");
    }

    if (failure.code === "FORBIDDEN") {
      error(403, failure.message);
    }

    error(failure.status ?? 400, failure.message);
  }

  return await privateFileDownload({
    fileName: result.value.fileName,
    role: actor.role,
    storageKey: result.value.storageKey,
    userId: actor.userId,
  });
};
