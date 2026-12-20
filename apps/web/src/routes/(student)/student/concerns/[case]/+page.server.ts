import { error } from "@sveltejs/kit";

import { readConcernDetailPage } from "#lib/server/student/account/concerns.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const result = await readConcernDetailPage({
    actor,
    slug: params.case,
  });

  if (result.kind === "notFound") {
    error(404, "The concern is not available.");
  }

  return { concern: result, reference: params.case };
}) satisfies PageServerLoad;
