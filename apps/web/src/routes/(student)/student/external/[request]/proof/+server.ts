import { error } from "@sveltejs/kit";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { externalRegistrationService } from "#lib/server/student/recruitment/external/service.server.ts";
import { privateFileDownload } from "#lib/server/student/recruitment/shared/download.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { RequestHandler } from "./$types";

export const GET = (async ({ locals, params, url }) => {
  const actor = await requireStudent(locals);
  const fileSlug = (url.searchParams.get("file") ?? "").trim();

  const result = await runServerEffect(
    externalRegistrationService.getProofDownload({
      actor,
      fileSlug: fileSlug.length > 0 ? fileSlug : null,
      requestId: params.request,
    })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND") {
      error(404, "File not found.");
    }

    if (failure.code === "FORBIDDEN") {
      error(403, "You cannot download this file.");
    }

    if (failure.code === "CONFLICT") {
      error(409, failure.message);
    }

    error(503, failure.message);
  }

  return await privateFileDownload({
    fileName: result.value.fileName,
    role: actor.role,
    storageKey: result.value.storageKey,
    userId: actor.userId,
  });
}) satisfies RequestHandler;
