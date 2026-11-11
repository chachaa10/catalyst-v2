import { listAudit } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runtime } from "../../../lib/server/runtime.server";
import type { PageServerLoad } from "./$types";

const targets = ["term", "section", "section-course"] as const;

export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const targetType = url.searchParams.get("target") ?? "";
  const targetId = url.searchParams.get("id") ?? "";
  const valid = (targets as readonly string[]).includes(targetType);

  try {
    const rows =
      valid && targetId !== ""
        ? await runtime.runPromise(listAudit({ actor, targetId, targetType }))
        : [];
    return { actor, rows, targetId, targetType, targets: [...targets], user };
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;
