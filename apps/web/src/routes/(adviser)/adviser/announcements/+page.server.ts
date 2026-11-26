import {
  announcementBodyMaxLength,
  announcementBodyMinLength,
  announcementReasonMinLength,
  announcementTitleMaxLength,
  announcementTitleMinLength,
} from "@catalyst-v2/core/placements";
import { fail } from "@sveltejs/kit";

import { manilaDateTimeToIso, todayManilaDate } from "#lib/ojt/manila.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  listAdviserAnnouncements,
  listAdviserSectionCourses,
  postAnnouncement,
  removeAnnouncement,
  updateAnnouncement,
} from "#lib/server/ojt/adviser.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** ADV-WF-003. The adviser posts to one own section course. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [announcements, sections] = await Promise.all([
    listAdviserAnnouncements({ actor }),
    listAdviserSectionCourses({ actor }),
  ]);

  return {
    announcements,
    limits: {
      bodyMax: announcementBodyMaxLength,
      bodyMin: announcementBodyMinLength,
      reasonMin: announcementReasonMinLength,
      titleMax: announcementTitleMaxLength,
      titleMin: announcementTitleMinLength,
    },
    sections: sections.ok ? sections.value : [],
    today: todayManilaDate(),
  };
}) satisfies PageServerLoad;

const readFields = (body: FormData) => {
  const endsAt = String(body.get("endsAt") ?? "").trim();
  const iso = endsAt.length > 0 ? manilaDateTimeToIso(endsAt) : null;

  if (endsAt.length > 0 && iso === null) {
    return { message: "Enter a valid end date.", ok: false as const };
  }

  return {
    ok: true as const,
    value: {
      body: String(body.get("body") ?? ""),
      endsAt: iso,
      title: String(body.get("title") ?? ""),
    },
  };
};

export const actions = {
  post: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "adviser");
    const body = await request.formData();
    const sectionCourseId = String(body.get("sectionCourseId") ?? "");
    const fields = readFields(body);

    if (sectionCourseId.length === 0) {
      return fail(400, { message: "Choose the section course." });
    }
    if (!fields.ok) {
      return fail(400, { message: fields.message });
    }

    const result = await postAnnouncement({
      actor,
      body: fields.value.body,
      endsAt: fields.value.endsAt,
      sectionCourseId,
      title: fields.value.title,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { notice: "The notice is on the board for the section course." };
  },
  remove: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "adviser");
    const body = await request.formData();
    const announcementId = String(body.get("announcementId") ?? "");
    const reason = String(body.get("reason") ?? "").trim();

    if (reason.length < announcementReasonMinLength) {
      return fail(400, {
        message: `Write a reason with ${announcementReasonMinLength} characters or more.`,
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
      notice:
        "The notice is removed for students. The row keeps its removal time and your reason.",
    };
  },
  update: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "adviser");
    const body = await request.formData();
    const announcementId = String(body.get("announcementId") ?? "");
    const fields = readFields(body);

    if (!fields.ok) {
      return fail(400, { message: fields.message });
    }

    const result = await updateAnnouncement({
      actor,
      announcementId,
      body: fields.value.body,
      endsAt: fields.value.endsAt,
      title: fields.value.title,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { notice: "The notice is saved. Students read the new words." };
  },
} satisfies Actions;
