import {
  closePosting,
  getPosting,
  listPostingPrograms,
  postingTakedownCategories,
  postingTakedownCategoryLabels,
  postingTakedownStatusLabels,
  postingTakedownStatuses,
  publishPosting,
  requestPostingRepublishReview,
  updatePosting,
} from "@catalyst-v2/core/internships";
import { error, fail } from "@sveltejs/kit";

import { postingFormChanges } from "#lib/features/company/postings/presentation.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import {
  parsePostingForm,
  postingFormValues,
} from "#lib/server/postings.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const failureResult = (cause: unknown) => {
  const failure = diagnose(cause);

  return fail(failure.status ?? 500, {
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
    ok: false,
  });
};

export const load = (async ({ locals, params }) => {
  const { actor, account } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const postingResult = await runServerEffect(
    getPosting({ actor, postingId: params.posting })
  );

  if (!postingResult.ok) {
    const failure = diagnose(postingResult.error);

    error(failure.status ?? 500, failure.message);
  }

  const programsResult = await runServerEffect(listPostingPrograms({ actor }));

  if (!programsResult.ok) {
    const failure = diagnose(programsResult.error);

    error(failure.status ?? 500, failure.message);
  }

  return {
    account,
    categories: postingTakedownCategories.map((value) => ({
      label: postingTakedownCategoryLabels[value],
      value,
    })),
    posting: postingResult.value,
    programs: programsResult.value,
    statuses: postingTakedownStatuses.map((value) => ({
      label: postingTakedownStatusLabels[value],
      value,
    })),
    values: postingFormValues(postingResult.value),
  };
}) satisfies PageServerLoad;

export const actions = {
  close: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();

    const result = await runServerEffect(
      closePosting({
        actor,
        postingId: params.posting,
        reason: textOf(body, "reason"),
      })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    return {
      message: `Intake closed for ${result.value.title}. Existing applications, interviews, offers and confirmed placements continue.`,
      ok: true,
    };
  },
  publish: async ({ locals, params }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const result = await runServerEffect(
      publishPosting({ actor, postingId: params.posting })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    return {
      message: `Posting published: ${result.value.title}. Students can now discover it.`,
      ok: true,
    };
  },
  requestReview: async ({ locals, params }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const result = await runServerEffect(
      requestPostingRepublishReview({ actor, postingId: params.posting })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    return {
      message: `Correction sent to the Company Auditor. ${result.value.title} stays hidden until review and republication.`,
      ok: true,
    };
  },
  save: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();

    const before = await runServerEffect(
      getPosting({ actor, postingId: params.posting })
    );

    if (!before.ok) {
      return failureResult(before.error);
    }

    const result = await runServerEffect(
      updatePosting({
        actor,
        input: parsePostingForm(body),
        postingId: params.posting,
      })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    const changes = postingFormChanges(before.value, result.value);

    return {
      changes,
      message:
        changes.length === 0
          ? `Posting checked: ${result.value.title}. No fields changed.`
          : `Posting updated: ${result.value.title}. Changed: ${changes
              .map((change) => change.label)
              .join(", ")}.`,
      ok: true,
    };
  },
} satisfies Actions;
