import {
  createPosting,
  listPostingPrograms,
} from "@catalyst-v2/core/internships";
import { error, fail } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import {
  emptyPostingFormValues,
  parsePostingForm,
} from "#lib/server/postings.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { actor, account } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const result = await runServerEffect(listPostingPrograms({ actor }));

  if (!result.ok) {
    const failure = diagnose(result.error);

    error(failure.status ?? 500, failure.message);
  }

  return {
    account,
    programs: result.value,
    values: emptyPostingFormValues(result.value),
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();

    const result = await runServerEffect(
      createPosting({ actor, input: parsePostingForm(body) })
    );

    if (!result.ok) {
      console.error(result.error);

      const failure = diagnose(result.error);

      return fail(failure.status ?? 500, {
        error: failure.message,
        fieldErrors: failure.fieldErrors ?? {},
      });
    }

    return {
      message: `Draft posting created: ${result.value.title}. Open the posting to publish it directly.`,
      ok: true,
      postingId: result.value.id,
    };
  },
} satisfies Actions;
