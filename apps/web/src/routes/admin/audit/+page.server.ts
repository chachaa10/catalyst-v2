import { listAudit } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";
import { Effect } from "effect";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import type { PageServerLoad } from "./$types";

const targets = ["term", "section", "section-course"] as const;

export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const targetType = url.searchParams.get("target") ?? "";
  const targetId = url.searchParams.get("id") ?? "";
  const valid = (targets as readonly string[]).includes(targetType);

  const result = await runServerEffect(
    valid && targetId !== ""
      ? listAudit({ actor, targetId, targetType })
      : Effect.succeed([])
  );
  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }
  return {
    actor,
    rows: result.value,
    targetId,
    targetType,
    targets: [...targets],
    user,
  };
}) satisfies PageServerLoad;
