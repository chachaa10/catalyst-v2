import {
  listPostings,
  postingTakedownStatusLabels,
  postingTakedownStatuses,
} from "@catalyst-v2/core/internships";
import { error } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) => {
  const { actor, account } = await loadRoleHome(locals.session, "auditor");
  const search = (url.searchParams.get("search") ?? "").trim();

  const result = await runServerEffect(
    listPostings({ actor, scope: "all", search })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    error(failure.status ?? 500, failure.message);
  }

  return {
    account,
    postings: result.value,
    search,
    statuses: postingTakedownStatuses.map((value) => ({
      label: postingTakedownStatusLabels[value],
      value,
    })),
  };
}) satisfies PageServerLoad;
