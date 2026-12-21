import { error, fail, redirect } from "@sveltejs/kit";

import { setStudentFlash } from "#lib/server/flash.server.ts";
import {
  runRequirementRemoveAction,
  runRequirementSubmitAction,
  runRequirementUploadAction,
} from "#lib/server/student/requirements/actions.server.ts";
import { loadRequirementDetail } from "#lib/server/student/requirements/load.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();
  const result = await loadRequirementDetail(actor, params.requirement);

  if (result.kind === "not_found") {
    error(404, "Requirement not found.");
  }

  return {
    requirementSlug: params.requirement,
    result,
    retryHref: `/student/requirements/${encodeURIComponent(params.requirement)}`,
  };
}) satisfies PageServerLoad;

export const actions = {
  remove: async ({ cookies, locals, request }) => {
    const actor = await requireStudent(locals);
    const outcome = await runRequirementRemoveAction(actor, request);

    if (!outcome.ok) {
      return fail(outcome.status, {
        action: outcome.action,
        error: outcome.error,
        fieldErrors: outcome.fieldErrors,
      });
    }

    const shortName =
      /\((?<shortName>[^)]+)\)\s*$/u.exec(outcome.value.requirementName)
        ?.groups?.["shortName"] ?? outcome.value.requirementName;

    const message =
      outcome.value.mode === "version"
        ? `Removed corrected file ${outcome.value.fileName}. ${shortName} stays ${outcome.value.statusLabel}.`
        : `Removed draft ${outcome.value.fileName}. ${shortName} is now ${outcome.value.statusLabel}.`;

    setStudentFlash(cookies, message, { tone: "success" });

    return redirect(
      303,
      `/student/requirements/${outcome.value.requirementSlug}`
    );
  },
  submit: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const outcome = await runRequirementSubmitAction(actor, request);

    if (!outcome.ok) {
      return fail(outcome.status, {
        action: outcome.action,
        error: outcome.error,
        fieldErrors: outcome.fieldErrors,
      });
    }

    return { submission: outcome.value };
  },
  upload: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const outcome = await runRequirementUploadAction(actor, request);

    if (!outcome.ok) {
      return fail(outcome.status, {
        action: outcome.action,
        error: outcome.error,
        fieldErrors: outcome.fieldErrors,
      });
    }

    return { upload: outcome.value };
  },
} satisfies Actions;
