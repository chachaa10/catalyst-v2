import { error, fail } from "@sveltejs/kit";

import { requireStudent } from "#lib/server/student/session.server.ts";
import {
  readOvertimePage,
  submitOvertimeFromForm,
} from "#lib/server/student/work/overtime.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();
  const placementSlug = params.placement;

  const result = await readOvertimePage({
    actor,
    placementId: placementSlug,
  });

  if (result.kind === "not_found") {
    error(404, "Placement record not found.");
  }

  return {
    placementSlug,
    result,
    retryHref: `/student/records/${encodeURIComponent(placementSlug)}/overtime`,
  };
}) satisfies PageServerLoad;

export const actions = {
  submit: async ({ locals, params, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();

    const outcome = await submitOvertimeFromForm({
      actor,
      formData,
      placementId: params.placement,
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return { submitted: outcome.value };
  },
} satisfies Actions;
