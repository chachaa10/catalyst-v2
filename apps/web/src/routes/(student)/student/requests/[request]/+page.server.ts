import {
  requestKindFilterOf,
  requestStatusFilterOf,
} from "@catalyst-v2/core/requests";
import { error, fail, redirect } from "@sveltejs/kit";

import { requestDetailHref } from "#lib/features/student/account/requests/helpers.ts";
import type { RequestFilters } from "#lib/features/student/account/requests/helpers.ts";
import { setStudentFlash } from "#lib/server/flash.server.ts";
import {
  readRequestDetailPage,
  withdrawRequestFromForm,
} from "#lib/server/student/account/requests.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params, url }) => {
  const { actor } = await parent();

  const result = await readRequestDetailPage({
    actor,
    slug: params.request,
  });

  if (result.kind === "notFound") {
    error(404, "The request is not available.");
  }

  if (result.kind === "redirect") {
    redirect(303, result.href);
  }

  const filters: RequestFilters = {
    kind: requestKindFilterOf(url.searchParams.get("type")),
    status: requestStatusFilterOf(url.searchParams.get("status")),
  };

  return { detail: result, filters, reference: params.request };
}) satisfies PageServerLoad;

export const actions = {
  withdraw: async ({ cookies, locals, params, url }) => {
    const actor = await requireStudent(locals);

    const outcome = await withdrawRequestFromForm({
      actor,
      slug: params.request,
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    setStudentFlash(
      cookies,
      `Withdrew the ${outcome.value.subjectLabel}. The request is cancelled and no longer waits for review.`,
      { title: "Request withdrawn", tone: "success" }
    );

    const filters: RequestFilters = {
      kind: requestKindFilterOf(url.searchParams.get("type")),
      status: requestStatusFilterOf(url.searchParams.get("status")),
    };

    return redirect(
      303,
      requestDetailHref(
        `/student/requests/${encodeURIComponent(params.request)}`,
        filters
      )
    );
  },
} satisfies Actions;
