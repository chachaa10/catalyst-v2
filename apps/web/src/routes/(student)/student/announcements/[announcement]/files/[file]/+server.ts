import { openStudentAnnouncementAttachment } from "@catalyst-v2/core/placements";
import { error } from "@sveltejs/kit";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { privateDownload } from "#lib/server/ojt/private-download.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await requireStudent(locals);

  const result = await runServerEffect(
    openStudentAnnouncementAttachment({
      actor,
      announcementSlug: params.announcement,
      fileSlug: params.file,
    })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND") {
      error(404, "File not available.");
    }

    if (failure.code === "CONFLICT") {
      error(409, failure.message);
    }

    error(503, "Could not prepare the document download.");
  }

  return await privateDownload({
    fileName: result.value.fileName,
    role: actor.role,
    storageKey: result.value.storageKey,
    userId: actor.userId,
  });
};
