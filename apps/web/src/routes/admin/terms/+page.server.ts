import { listTerms } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import { loadCan, requirePermission } from "../../../lib/server/permission.js";
import type { PageServerLoad } from "./$types";

const states = new Set(["all", "planned", "active", "closed"]);
const archives = new Set(["active", "archived", "all"]);

export const load = (async ({ request, url }) => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "term",
    targetType: "term",
  });

  const search = url.searchParams.get("search") ?? "";
  const rawState = url.searchParams.get("state") ?? "all";
  const state = states.has(rawState) ? rawState : "all";
  const rawArchive = url.searchParams.get("archive") ?? "active";
  const archive = archives.has(rawArchive) ? rawArchive : "active";

  const result = await runServerEffect(
    listTerms({ actor, archive, search, state })
  );

  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }

  const can = await loadCan(actor);

  return {
    archive,
    canCreate: can("term", "create"),
    search,
    state,
    terms: result.value,
  };
}) satisfies PageServerLoad;
