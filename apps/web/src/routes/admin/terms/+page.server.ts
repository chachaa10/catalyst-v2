import { listTerms } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runtime } from "../../../lib/server/runtime.server";
import type { PageServerLoad } from "./$types";

const states = new Set(["all", "planned", "active", "closed"]);
const archives = new Set(["active", "archived", "all"]);

export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const search = url.searchParams.get("search") ?? "";
  const rawState = url.searchParams.get("state") ?? "all";
  const state = states.has(rawState) ? rawState : "all";
  const rawArchive = url.searchParams.get("archive") ?? "active";
  const archive = archives.has(rawArchive) ? rawArchive : "active";

  try {
    const terms = await runtime.runPromise(
      listTerms({ actor, archive, search, state })
    );
    return { actor, archive, search, state, terms, user };
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;
