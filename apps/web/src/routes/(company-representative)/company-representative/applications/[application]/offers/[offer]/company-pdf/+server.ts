import { getOfferCompanyPdf } from "@catalyst-v2/core/applications";
import { error } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { privateDownload } from "#lib/server/ojt/private-download.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  if (locals.session === null) {
    error(404, "Document not found.");
  }

  const { actor } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const result = await runServerEffect(
    getOfferCompanyPdf({ actor, offerId: params.offer })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    error(
      failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN"
        ? 404
        : (failure.status ?? 400),
      failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN"
        ? "Document not found."
        : failure.message
    );
  }

  return privateDownload({
    contentType: result.value.mimeType,
    fileName: result.value.fileName,
    role: actor.role,
    storageKey: result.value.storageKey,
    userId: actor.userId,
  });
};
