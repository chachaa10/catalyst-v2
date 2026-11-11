import { listTerms } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runtime } from "../../../lib/server/runtime.server";
import type { PageServerLoad } from "./$types";

const states = new Set(["all", "planned", "active", "closed"]);

export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const search = url.searchParams.get("search") ?? "";
  const rawState = url.searchParams.get("state") ?? "all";
  const state = states.has(rawState) ? rawState : "all";

  try {
    const terms = await runtime.runPromise(listTerms({ actor, search, state }));
    return { actor, search, state, terms, user };
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;
