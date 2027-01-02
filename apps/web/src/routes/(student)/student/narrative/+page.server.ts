import { fail } from "@sveltejs/kit";

import { pageOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";
import {
  narrativePage,
  saveNarrative,
  sendNarrative,
} from "#lib/server/student/work/narrative.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const historyPage = pageOf(url.searchParams.get("history"));

  const deferred = (async () => {
    const result = await runServerEffect(narrativePage(actor, historyPage));

    return result.ok
      ? { ...result.value, error: null }
      : {
          error: diagnose(result.error).message,
          workspace: null,
          placementSlug: null,
          supportingDocuments: [],
        };
  })();

  return { deferred };
}) satisfies PageServerLoad;

const failure = (cause: unknown, field: string) => {
  const detail = diagnose(cause);

  return fail(detail.status ?? 500, {
    error: detail.message,
    fieldErrors: detail.status === 400 ? { [field]: detail.message } : {},
  });
};

export const actions = {
  save: async ({ locals, request }) => {
    const actor = await requireStudent(locals);

    const result = await runServerEffect(
      saveNarrative(actor, await request.formData())
    );

    return result.ok
      ? { message: `Saved ${result.value.fileName} as your private draft.` }
      : failure(result.error, "file");
  },
  submit: async ({ locals, request }) => {
    const actor = await requireStudent(locals);

    const result = await runServerEffect(
      sendNarrative(actor, await request.formData())
    );

    return result.ok
      ? {
          message: `Narrative version ${result.value.revision} submitted to your Adviser for review.`,
        }
      : failure(result.error, "documentId");
  },
} satisfies Actions;
