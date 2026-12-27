import {
  isOjtTemplateKind,
  openOjtTemplate,
} from "@catalyst-v2/core/placements";
import { error } from "@sveltejs/kit";

import { requireAdviser } from "#lib/server/adviser-session.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { privateDownload } from "#lib/server/ojt/private-download.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await requireAdviser(locals);

  if (!isOjtTemplateKind(params.kind)) {
    error(404, "Template not found.");
  }

  const result = await runServerEffect(
    openOjtTemplate({ actor, kind: params.kind })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);
    error(failure.status ?? 404, failure.message);
  }

  return privateDownload({
    fileName: result.value.fileName,
    role: actor.role,
    storageKey: result.value.storageKey,
    userId: actor.userId,
  });
};
