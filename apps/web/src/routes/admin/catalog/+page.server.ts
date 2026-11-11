import { getCatalog } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runtime } from "../../../lib/server/runtime.server";
import type { PageServerLoad } from "./$types";

export const load = (async ({ request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  try {
    const catalog = await runtime.runPromise(getCatalog({ actor }));
    return { actor, catalog, user };
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;
