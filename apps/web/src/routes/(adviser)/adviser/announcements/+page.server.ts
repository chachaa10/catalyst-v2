import {
  announcementBodyMaxLength,
  announcementBodyMinLength,
  announcementReasonMinLength,
  announcementTitleMaxLength,
  announcementTitleMinLength,
} from "@catalyst-v2/core/placements";
import { fail } from "@sveltejs/kit";

import { manilaDateTimeToIso, todayManilaDate } from "#lib/ojt/manila.js";
import {
  listAdviserAnnouncements,
  listAdviserSectionCourses,
  postAnnouncement,
  removeAnnouncement,
  updateAnnouncement,
} from "#lib/server/ojt/adviser.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";

import { adviserActor } from "../adviser-request.server.js";
import {
  announcementPostSchema,
  announcementRemoveSchema,
  announcementUpdateSchema,
  fieldErrorsOf,
} from "../adviser-schemas.js";
import type { Actions, PageServerLoad } from "./$types";

/** ADV-WF-003. The adviser posts to one own section course. */
export const load = (async ({ depends, parent }) => {
  depends("app:adviser");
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
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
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

const checkScope = async (
  locals: Parameters<typeof adviserActor>[0],
  body: FormData
) => {
  const actor = await adviserActor(locals);
  const assignment = body.get("assignment");
  return assignment !== null && assignment !== actor.assignmentId
    ? { error: "The active role changed. Reopen Announcements." }
    : { actor };
};

export const actions = {
  post: async ({ locals, request }) => {
    const body = await request.formData();
    const scoped = await checkScope(locals, body);
    if ("error" in scoped) {
      return fail(403, { message: scoped.error });
    }
    const sectionCourseId = String(body.get("sectionCourseId") ?? "");
    const parsed = announcementPostSchema.safeParse({
      assignment: String(body.get("assignment") ?? ""),
      body: String(body.get("body") ?? ""),
      endsAt: String(body.get("endsAt") ?? ""),
      sectionCourseId,
      title: String(body.get("title") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        fieldErrors: fieldErrorsOf(parsed),
        message: parsed.error.issues[0]?.message ?? "Check the notice.",
      });
    }
    if (sectionCourseId.length === 0) {
      return fail(400, { message: "Choose the section course." });
    }
    const fields = readFields(body);
    if (!fields.ok) {
      return fail(400, { message: fields.message });
    }

    const result = await postAnnouncement({
      actor: scoped.actor,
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

    return {
      changed: true,
      notice: "The notice is on the board for the section course.",
    };
  },
  remove: async ({ locals, request }) => {
    const body = await request.formData();
    const scoped = await checkScope(locals, body);
    if ("error" in scoped) {
      return fail(403, { message: scoped.error });
    }
    const announcementId = String(body.get("announcementId") ?? "");
    const parsed = announcementRemoveSchema.safeParse({
      announcementId,
      assignment: String(body.get("assignment") ?? ""),
      reason: String(body.get("reason") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        fieldErrors: fieldErrorsOf(parsed),
        message: `Write a reason with ${announcementReasonMinLength} characters or more.`,
      });
    }

    const result = await removeAnnouncement({
      actor: scoped.actor,
      announcementId,
      reason: parsed.data.reason,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      changed: true,
      notice:
        "The notice is removed for students. The row keeps its removal time and your reason.",
    };
  },
  update: async ({ locals, request }) => {
    const body = await request.formData();
    const scoped = await checkScope(locals, body);
    if ("error" in scoped) {
      return fail(403, { message: scoped.error });
    }
    const announcementId = String(body.get("announcementId") ?? "");
    const parsed = announcementUpdateSchema.safeParse({
      announcementId,
      assignment: String(body.get("assignment") ?? ""),
      body: String(body.get("body") ?? ""),
      endsAt: String(body.get("endsAt") ?? ""),
      title: String(body.get("title") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        fieldErrors: fieldErrorsOf(parsed),
        message: parsed.error.issues[0]?.message ?? "Check the notice.",
      });
    }
    const fields = readFields(body);
    if (!fields.ok) {
      return fail(400, { message: fields.message });
    }

    const result = await updateAnnouncement({
      actor: scoped.actor,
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

    return {
      changed: true,
      notice: "The notice is saved. Students read the new words.",
    };
  },
} satisfies Actions;
