import { fail, redirect } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import {
  inboxThreadHref,
  readInboxPage,
  startConversationFromForm,
} from "#lib/server/student/communication/inbox.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const basePath = "/company-representative/inbox";

const filtersOf = (url: URL) => ({
  category: url.searchParams.get("category"),
  query: url.searchParams.get("q"),
  view: url.searchParams.get("view"),
});

export const load = (async ({ locals, url }) => {
  const { account, actor } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const filters = filtersOf(url);

  const page = await readInboxPage({
    about: url.searchParams.get("about"),
    actor,
    filters,
  });

  if (page.kind === "ready" && page.start?.kind === "thread") {
    return redirect(303, inboxThreadHref(page.start.slug, filters, basePath));
  }

  return {
    account,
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
  start: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const formData = await request.formData();

    const textOf = (name: string) => {
      const value = formData.get(name);

      return value instanceof File || value === null ? null : value;
    };

    const outcome = await startConversationFromForm({
      actor,
      basePath,
      filters: {
        category: textOf("returnCategory"),
        query: textOf("returnQuery"),
        view: textOf("returnView"),
      },
      formData,
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return redirect(303, outcome.value.redirectTo);
  },
} satisfies Actions;
