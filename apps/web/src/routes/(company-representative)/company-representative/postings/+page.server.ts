import {
  listPostings,
  postingTakedownCategories,
  postingTakedownCategoryLabels,
  postingTakedownStatusLabels,
  postingTakedownStatuses,
} from "@catalyst-v2/core/internships";
import { error } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { takePostingFlash } from "#lib/server/flash.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ cookies, locals }) => {
  const { actor, account } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const result = await runServerEffect(
    listPostings({ actor, scope: "mine", search: "" })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    error(failure.status ?? 500, failure.message);
  }

  return {
    account,
    flash: takePostingFlash(cookies),
    categories: postingTakedownCategories.map((value) => ({
      label: postingTakedownCategoryLabels[value],
      value,
    })),
    postings: result.value,
    statuses: postingTakedownStatuses.map((value) => ({
      label: postingTakedownStatusLabels[value],
      value,
    })),
  };
}) satisfies PageServerLoad;
