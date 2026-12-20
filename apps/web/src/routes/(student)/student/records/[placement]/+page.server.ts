import { error } from "@sveltejs/kit";

import { loadOjtRecordsDetail } from "#lib/server/student/records/load.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();
  const retryHref = `/student/records/${encodeURIComponent(params.placement)}`;
  const result = await loadOjtRecordsDetail(actor, params.placement);

  if (result.kind === "not_found") {
    error(404, "Placement record not found.");
  }

  if (result.kind === "error") {
    return {
      result: { kind: "error" as const, message: result.message },
      retryHref,
    };
  }

  return { result, retryHref };
}) satisfies PageServerLoad;
