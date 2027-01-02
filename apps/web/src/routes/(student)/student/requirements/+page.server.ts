import { fail } from "@sveltejs/kit";

import { runRequirementFolderAction } from "#lib/server/student/requirements/actions.server.ts";
import { loadRequirementsList } from "#lib/server/student/requirements/load.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const resolveDeferred = async () => ({
    result: await loadRequirementsList(actor),
    retryHref: "/student/requirements",
  });

  const deferred = resolveDeferred();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  submitFolder: async ({ locals }) => {
    const actor = await requireStudent(locals);
    const outcome = await runRequirementFolderAction(actor);

    if (!outcome.ok) {
      return fail(outcome.status, {
        action: outcome.action,
        error: outcome.error,
        fieldErrors: outcome.fieldErrors,
      });
    }

    return { folder: outcome.value };
  },
} satisfies Actions;
