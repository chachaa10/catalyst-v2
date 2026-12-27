import { getCompanyApplicationDocument } from "@catalyst-v2/core/applications";
import { getActor } from "@catalyst-v2/core/identity";
import { error } from "@sveltejs/kit";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { privateDownload } from "#lib/server/ojt/private-download.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  if (locals.session === null) {
    error(404, "Document not found.");
  }

  const actorResult = await runServerEffect(
    getActor({ userId: locals.session.user.id })
  );

  if (!actorResult.ok) {
    error(404, "Document not found.");
  }

  const actor = actorResult.value;

  if (actor === null || actor.role !== "company_representative") {
    error(404, "Document not found.");
  }

  const result = await runServerEffect(
    getCompanyApplicationDocument({
      actor,
      applicationId: params.application,
      documentId: params.documentId,
    })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN") {
      error(failure.code === "FORBIDDEN" ? 403 : 404, failure.message);
    }

    error(failure.status ?? 400, failure.message);
  }

  return privateDownload({
    fileName: result.value.fileName,
    role: actor.role,
    storageKey: result.value.storageKey,
    userId: actor.userId,
  });
};
