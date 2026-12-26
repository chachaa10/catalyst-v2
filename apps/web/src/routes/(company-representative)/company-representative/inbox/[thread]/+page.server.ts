import { randomUUID } from "node:crypto";

import { error, fail } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import {
  rawTextOf,
  trimmedTextOf,
} from "#lib/server/student/communication/form.server.ts";
import {
  readThreadPage,
  sendMessageFromForm,
} from "#lib/server/student/communication/inbox.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const basePath = "/company-representative/inbox";

export const load = (async ({ locals, params, url }) => {
  const { account, actor } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const result = await readThreadPage({
    actor,
    basePath,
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
    account,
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
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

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
