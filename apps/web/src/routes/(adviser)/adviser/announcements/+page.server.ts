import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  listAdviserAnnouncements,
  listAdviserSectionCourses,
  ojtFailureStatus,
  postAnnouncement,
  removeAnnouncement,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** ADV-WF-003. The announcement tells students when to bring signed WARs. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [announcements, sections] = await Promise.all([
    listAdviserAnnouncements({ actor }),
    listAdviserSectionCourses({ actor }),
  ]);

  return {
    announcements,
    sections: sections.ok ? sections.value : [],
  };
}) satisfies PageServerLoad;

export const actions = {
  post: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "adviser");
    const body = await request.formData();
    const title = String(body.get("title") ?? "").trim();
    const message = String(body.get("body") ?? "").trim();
    const sectionCourseId = String(body.get("sectionCourseId") ?? "");
    const endsAt = String(body.get("endsAt") ?? "").trim();

    if (
      title.length < 3 ||
      message.length < 10 ||
      sectionCourseId.length === 0
    ) {
      return fail(400, {
        message:
          "Add a title of 3 characters or more, a body of 10 characters or more, and one section course.",
      });
    }

    const result = await postAnnouncement({
      actor,
      body: message,
      endsAt: endsAt.length > 0 ? endsAt : null,
      sectionCourseId,
      title,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { notice: "The announcement is on the board for the students." };
  },
  remove: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "adviser");
    const body = await request.formData();
    const announcementId = String(body.get("announcementId") ?? "");
    const reason = String(body.get("reason") ?? "").trim();

    if (reason.length < 5) {
      return fail(400, {
        message: "State the reason in 5 characters or more.",
      });
    }

    const result = await removeAnnouncement({
      actor,
      announcementId,
      reason,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice: "The announcement is removed. The change stays on record.",
    };
  },
} satisfies Actions;
