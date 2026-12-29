import { openNarrativeVersion } from "@catalyst-v2/core/ojt-records";
import { error } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { privateDownload } from "#lib/server/ojt/private-download.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const { actor } = await loadRoleHome(locals.session, "adviser");

  const result = await runServerEffect(
    openNarrativeVersion({
      actor,
      placementId: params.placement,
      documentId: params.documentId,
    })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if ((failure.status ?? 500) >= 500) {
      error(500, "The download failed. Please try again.");
    }

    error(404, "This Narrative version is unavailable.");
  }

  return privateDownload({
    fileName: result.value.fileName,
    storageKey: result.value.storageKey,
    contentType: "application/pdf",
    inline: true,
    role: actor.role,
    userId: actor.userId,
  });
};
