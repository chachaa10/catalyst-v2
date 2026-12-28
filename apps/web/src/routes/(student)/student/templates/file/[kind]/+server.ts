import { error } from "@sveltejs/kit";

import { privateDownload } from "#lib/server/ojt/private-download.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";
import { openTemplateDownload } from "#lib/server/student/templates/download.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params, url }) => {
  const actor = await requireStudent(locals);

  const outcome = await openTemplateDownload(
    actor,
    params.kind,
    url.searchParams.get("variant")
  );

  if (!outcome.ok) {
    error(outcome.status, outcome.message);
  }

  return privateDownload({
    fileName: outcome.value.fileName,
    role: actor.role,
    storageKey: outcome.value.storageKey,
    userId: actor.userId,
  });
};
