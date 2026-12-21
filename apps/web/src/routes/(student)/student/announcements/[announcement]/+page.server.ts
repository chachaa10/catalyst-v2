import { error, fail } from "@sveltejs/kit";

import {
  runAnnouncementAcknowledgeAction,
  runAnnouncementReadAction,
} from "#lib/server/student/announcements/actions.server.ts";
import { loadAnnouncementDetail } from "#lib/server/student/announcements/load.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ isDataRequest, parent, params }) => {
  const { actor } = await parent();

  const result = await loadAnnouncementDetail(
    actor,
    params.announcement,
    !isDataRequest
  );

  const retryHref = `/student/announcements/${encodeURIComponent(params.announcement)}`;

  if (result.kind === "not_found") {
    error(404, "Announcement not found.");
  }

  if (result.kind === "error") {
    return {
      result: { kind: "error" as const, message: result.message },
      retryHref,
    };
  }

  return { result, retryHref };
}) satisfies PageServerLoad;

export const actions = {
  acknowledge: async ({ locals, params }) => {
    const actor = await requireStudent(locals);

    const outcome = await runAnnouncementAcknowledgeAction(
      actor,
      params.announcement
    );

    if (!outcome.ok) {
      return fail(outcome.status, { error: outcome.error });
    }

    return {
      acknowledgedAt: outcome.value.acknowledgedAt,
      title: outcome.value.title,
    };
  },
  read: async ({ locals, params }) => {
    const actor = await requireStudent(locals);
    const outcome = await runAnnouncementReadAction(actor, params.announcement);

    if (!outcome.ok) {
      return fail(outcome.status, { readError: outcome.error });
    }

    return { readAt: outcome.value.readAt };
  },
} satisfies Actions;
