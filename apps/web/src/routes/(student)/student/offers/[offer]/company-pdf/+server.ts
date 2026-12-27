import { getOfferCompanyPdf } from "@catalyst-v2/core/applications";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import {
  privateDocumentError,
  privateFileDownload,
} from "#lib/server/student/recruitment/shared/download.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await requireStudent(locals);

  const result = await runServerEffect(
    getOfferCompanyPdf({ actor, offerId: params.offer })
  );

  if (!result.ok) {
    privateDocumentError(result.error);
  }

  return privateFileDownload({
    fileName: result.value.fileName,
    role: actor.role,
    storageKey: result.value.storageKey,
    userId: actor.userId,
  });
};
