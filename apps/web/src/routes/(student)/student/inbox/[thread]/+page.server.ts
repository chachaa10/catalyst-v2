import { randomUUID } from "node:crypto";

import { error, fail } from "@sveltejs/kit";

import {
  rawTextOf,
  trimmedTextOf,
} from "#lib/server/student/communication/form.server.ts";
import {
  readThreadPage,
  sendMessageFromForm,
} from "#lib/server/student/communication/inbox.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params, url }) => {
  const { actor } = await parent();

  const result = await readThreadPage({
    actor,
    filters: {
      category: url.searchParams.get("category"),
      query: url.searchParams.get("q"),
      view: url.searchParams.get("view"),
    },
    threadSlug: params.thread,
  });

  if (result.kind === "notFound") {
    error(404, "The conversation is not available.");
  }

  return {
    page: result,
    query: {
      category: url.searchParams.get("category") ?? "",
      q: url.searchParams.get("q") ?? "",
      view: url.searchParams.get("view") ?? "",
    },
    sendNonce: randomUUID(),
    threadSlug: params.thread,
  };
}) satisfies PageServerLoad;

export const actions = {
  send: async ({ locals, params, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();

    const outcome = await sendMessageFromForm({
      actor,
      formData,
      threadSlug: params.thread,
    });

    if (!outcome.ok) {
      return fail(outcome.status, {
        ...outcome.failure,
        draftBody: rawTextOf(formData, "body"),
        draftNonce: trimmedTextOf(formData, "nonce"),
      });
    }

    return { sent: outcome.value };
  },
} satisfies Actions;
