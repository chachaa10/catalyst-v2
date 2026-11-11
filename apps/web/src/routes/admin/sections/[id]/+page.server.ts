import { getSection } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runtime } from "../../../../lib/server/runtime.server";
import type { PageServerLoad } from "./$types";

export const load = (async ({ params, request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  try {
    const section = await runtime.runPromise(
      getSection({ actor, id: params.id })
    );
    if (!section) {
      error(404, "Section not found.");
    }
    return { actor, section, user };
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;
