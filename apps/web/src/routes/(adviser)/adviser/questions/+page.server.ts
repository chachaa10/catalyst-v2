import {
  readInboxList,
  readInboxThread,
  sendInboxMessage,
} from "@catalyst-v2/core/notifications";
import { error, fail } from "@sveltejs/kit";
import { Schema, Result } from "effect";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) => {
  const { actor } = await loadRoleHome(locals.session, "adviser");

  const list = await runServerEffect(
    readInboxList({ actor, category: null, view: null, search: null })
  );

  if (!list.ok) {
    console.error(list.error);
    error(500, "Could not load student questions.");
  }

  const threadSlug = url.searchParams.get("thread");

  if (threadSlug === null || threadSlug === "") {
    return { items: list.value.items, thread: null };
  }

  const thread = await runServerEffect(
    readInboxThread({ actor, threadSlug, now: new Date() })
  );

  if (!thread.ok) {
    console.error(thread.error);
    error(404, "This question is unavailable.");
  }

  return { items: list.value.items, thread: thread.value };
}) satisfies PageServerLoad;

const reply = Schema.decodeUnknownResult(
  Schema.Trim.pipe(
    Schema.check(Schema.isMinLength(1), Schema.isMaxLength(4000))
  )
);

export const actions = {
  default: async ({ locals, request, url }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const threadSlug = url.searchParams.get("thread");

    if (threadSlug === null || threadSlug === "") {
      return fail(404, { problem: "Choose a question first." });
    }

    const fields = await request.formData();
    const body = reply(fields.get("body"));

    if (Result.isFailure(body)) {
      return fail(400, { problem: "Enter a reply of up to 4,000 characters." });
    }

    const sent = await runServerEffect(
      sendInboxMessage({
        actor,
        threadSlug,
        body: body.success,
        now: new Date(),
        attachments: [],
        nonce: null,
      })
    );

    if (!sent.ok) {
      console.error(sent.error);

      return fail(400, {
        problem:
          "Could not send your reply. Check the message and refresh the question.",
      });
    }

    return { problem: null };
  },
} satisfies Actions;
