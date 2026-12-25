import {
  getPosting,
  postingTakedownCategories,
  postingTakedownCategoryLabels,
  postingTakedownStatusLabels,
  postingTakedownStatuses,
  reviewPostingRepublish,
  takeDownPosting,
} from "@catalyst-v2/core/internships";
import { error, fail } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const failureResult = (cause: unknown) => {
  const failure = diagnose(cause);

  return fail(failure.status ?? 500, {
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
  });
};

export const load = (async ({ locals, params }) => {
  const { actor, account } = await loadRoleHome(locals.session, "auditor");

  const result = await runServerEffect(
    getPosting({ actor, postingId: params.posting })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    error(failure.status ?? 500, failure.message);
  }

  return {
    account,
    categories: postingTakedownCategories.map((value) => ({
      label: postingTakedownCategoryLabels[value],
      value,
    })),
    posting: result.value,
    statuses: postingTakedownStatuses.map((value) => ({
      label: postingTakedownStatusLabels[value],
      value,
    })),
  };
}) satisfies PageServerLoad;

export const actions = {
  review: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();
    const decision = textOf(body, "decision");

    if (decision !== "approve" && decision !== "return") {
      return fail(400, { error: "Choose a review decision." });
    }

    const result = await runServerEffect(
      reviewPostingRepublish({
        actor,
        decision,
        note: textOf(body, "note"),
        postingId: params.posting,
      })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    return {
      message:
        decision === "approve"
          ? `Correction approved. The representative can now republish ${result.value.title}.`
          : `Correction returned. The representative can correct ${result.value.title} and request review again.`,
      ok: true,
    };
  },
  takeDown: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();

    const result = await runServerEffect(
      takeDownPosting({
        actor,
        category: textOf(body, "category"),
        explanation: textOf(body, "explanation"),
        postingId: params.posting,
      })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    return {
      message: `Posting taken down. ${result.value.title} is hidden from students. Upcoming interviews are cancelled and participants notified.`,
      ok: true,
    };
  },
} satisfies Actions;
