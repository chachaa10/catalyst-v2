import { resolve } from "$app/paths";
import {
  publicationDraftSchema,
  savePublicationDraft,
} from "@catalyst-v2/core/internships";
import { fail, redirect } from "@sveltejs/kit";
import { Effect, Schema } from "effect";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { setPostingFlash } from "#lib/server/flash.server.ts";
import { postingDraftSeed } from "#lib/server/postings.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { account } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  return { account };
}) satisfies PageServerLoad;

export const actions = {
  start: async ({ cookies, locals, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();
    const title = textOf(body, "title");

    const result = await runServerEffect(
      Schema.decodeEffect(publicationDraftSchema)(postingDraftSeed(title)).pipe(
        Effect.flatMap((draft) => savePublicationDraft({ actor, draft }))
      )
    );

    if (!result.ok) {
      const failure = diagnose(result.error);

      return fail(failure.status ?? 500, {
        error: failure.message,
        fieldErrors: failure.fieldErrors ?? {},
        title,
      });
    }

    const path = resolve(
      "/(company-representative)/company-representative/postings/[posting]",
      {
        posting: result.value.id,
      }
    );

    setPostingFlash(
      cookies,
      `${result.value.title || "Untitled internship"} is a private draft.`,
      "Draft created"
    );

    return redirect(303, path);
  },
} satisfies Actions;
