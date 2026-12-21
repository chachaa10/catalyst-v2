import { fail, redirect } from "@sveltejs/kit";

import { setStudentFlash } from "#lib/server/flash.server.ts";
import {
  inboxThreadHref,
  readInboxPage,
  startConversationFromForm,
} from "#lib/server/student/communication/inbox.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const filtersOf = (url: URL) => ({
  category: url.searchParams.get("category"),
  query: url.searchParams.get("q"),
  view: url.searchParams.get("view"),
});

export const load = (async ({ cookies, parent, url }) => {
  const { actor } = await parent();
  const filters = filtersOf(url);

  const page = await readInboxPage({
    about: url.searchParams.get("about"),
    actor,
    filters,
  });

  if (page.kind === "ready" && page.start?.kind === "thread") {
    setStudentFlash(
      cookies,
      page.start.created
        ? `Started a new conversation about ${page.start.label}.`
        : `Opened the existing conversation about ${page.start.label}.`,
      {
        title: page.start.created
          ? "Conversation started"
          : "Conversation opened",
        tone: "success",
      }
    );

    return redirect(303, inboxThreadHref(page.start.slug, filters));
  }

  return {
    contexts: page.kind === "ready" ? page.contexts : [],
    list:
      page.kind === "ready"
        ? { kind: "ready" as const, value: page.list }
        : { kind: "error" as const, message: page.message },
    query: {
      category: filters.category ?? "",
      q: filters.query ?? "",
      view: filters.view ?? "",
    },
    startNotice:
      page.kind === "ready" && page.start?.kind === "unavailable"
        ? page.start.reason
        : null,
  };
}) satisfies PageServerLoad;

export const actions = {
  start: async ({ cookies, locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();

    const textOf = (name: string) => {
      const value = formData.get(name);

      return value instanceof File || value === null ? null : value;
    };

    const filters = {
      category: textOf("returnCategory"),
      query: textOf("returnQuery"),
      view: textOf("returnView"),
    };

    const outcome = await startConversationFromForm({
      actor,
      filters,
      formData,
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    setStudentFlash(cookies, outcome.value.text, {
      title: outcome.value.title,
      tone: "success",
    });

    return redirect(303, outcome.value.redirectTo);
  },
} satisfies Actions;
