import {
  announcementBodyMaxLength,
  announcementBodyMinLength,
  announcementReasonMinLength,
  announcementTitleMaxLength,
  announcementTitleMinLength,
} from "@catalyst-v2/core/placements";
import { fail } from "@sveltejs/kit";
import { z } from "zod";

import { manilaDateTimeToIso, todayManilaDate } from "#lib/ojt/manila.js";
import {
  listAdviserAnnouncements,
  listAdviserSectionCourses,
  postAnnouncement,
  removeAnnouncement,
  updateAnnouncement,
} from "#lib/server/ojt/adviser.server.js";
import type { OjtFailure } from "#lib/server/ojt/result.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";
import { adviserActor } from "@/routes/(adviser)/adviser/adviser-request.server.js";
import {
  announcementPostSchema,
  announcementRemoveSchema,
  announcementUpdateSchema,
  fieldErrorsOf,
} from "@/routes/(adviser)/adviser/adviser-schemas.js";

import type { Actions, PageServerLoad } from "./$types";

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

const text = (form: FormData, name: string) => {
  const value = z.string().safeParse(form.get(name));

  return value.success ? value.data : "";
};

const failureSchema = z.object({
  code: z.enum([
    "UNAVAILABLE",
    "VALIDATION",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "CONFLICT",
    "DATABASE",
    "INTERNAL",
  ]),
  message: z.string(),
});

const fallbackFailure = {
  code: "INTERNAL",
  message: "The request failed. Try again.",
} satisfies OjtFailure;

const readFields = (body: FormData) => {
  const endsAt = text(body, "endsAt").trim();
  const iso = endsAt.length > 0 ? manilaDateTimeToIso(endsAt) : null;

  if (endsAt.length > 0 && iso === null) {
    return { message: "Enter a valid end date.", ok: false as const };
  }

  return {
    ok: true as const,
    value: {
      body: text(body, "body"),
      endsAt: iso,
      title: text(body, "title"),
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

    const sectionCourseId = text(body, "sectionCourseId");

    const parsed = announcementPostSchema.safeParse({
      assignment: text(body, "assignment"),
      body: text(body, "body"),
      endsAt: text(body, "endsAt"),
      sectionCourseId,
      title: text(body, "title"),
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

    if ("failure" in result) {
      const raw: unknown = result.failure;

      const parsedFailure = failureSchema.safeParse(raw);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : fallbackFailure;

      return fail(ojtFailureStatus(failure), {
        message: failure.message,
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

    const announcementId = text(body, "announcementId");

    const parsed = announcementRemoveSchema.safeParse({
      announcementId,
      assignment: text(body, "assignment"),
      reason: text(body, "reason"),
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

    if ("failure" in result) {
      const raw: unknown = result.failure;

      const parsedFailure = failureSchema.safeParse(raw);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : fallbackFailure;

      return fail(ojtFailureStatus(failure), {
        message: failure.message,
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

    const announcementId = text(body, "announcementId");

    const parsed = announcementUpdateSchema.safeParse({
      announcementId,
      assignment: text(body, "assignment"),
      body: text(body, "body"),
      endsAt: text(body, "endsAt"),
      title: text(body, "title"),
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

    if ("failure" in result) {
      const raw: unknown = result.failure;

      const parsedFailure = failureSchema.safeParse(raw);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : fallbackFailure;

      return fail(ojtFailureStatus(failure), {
        message: failure.message,
      });
    }

    return {
      changed: true,
      notice: "The notice is saved. Students read the new words.",
    };
  },
} satisfies Actions;
