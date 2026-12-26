import { getOfferCompanyPdf } from "@catalyst-v2/core/applications";
import { error } from "@sveltejs/kit";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { privateFileDownload } from "#lib/server/student/recruitment/shared/download.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await requireStudent(locals);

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

  return privateFileDownload({
    fileName: result.value.fileName,
    role: actor.role,
    storageKey: result.value.storageKey,
    userId: actor.userId,
  });
};
