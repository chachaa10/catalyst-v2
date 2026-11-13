import { getCatalog } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import type { PageServerLoad } from "./$types";

export const load = (async ({ request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  const result = await runServerEffect(getCatalog({ actor }));
  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }
  return { actor, catalog: result.value, user };
}) satisfies PageServerLoad;
