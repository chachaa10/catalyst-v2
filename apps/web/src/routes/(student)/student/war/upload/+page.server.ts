import { error, fail, redirect } from "@sveltejs/kit";
import { z } from "zod";

import { signedWarSchema } from "#lib/ojt/war-schema.js";
import { mondayOf, todayIso, weekDays } from "#lib/ojt/week.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnPlacement,
  listOwnWarWeeks,
  ojtFailureStatus,
  submitSignedWar,
} from "#lib/server/ojt/gateway.server.js";
import type { OjtFailure } from "#lib/server/ojt/result.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import type { Actions, PageServerLoad } from "./$types";
import type { UploadFailure } from "./upload-action.js";

const ojtFailureSchema = z.object({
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

const uploadFailureSchema = z.object({ message: z.string() });

const submitResultSchema = z.discriminatedUnion("ok", [
  z.object({ failure: ojtFailureSchema, ok: z.literal(false) }),
  z.object({ ok: z.literal(true), value: z.object({ reportId: z.string() }) }),
]);

const fallbackFailure = {
  code: "INTERNAL",
  message: "The request failed. Try again.",
} satisfies OjtFailure;

const isOkResult = <T>(result: {
  ok: boolean;
  value?: T;
}): result is { ok: true; value: T } =>
  result.ok && "value" in result && result.value !== undefined;

const isFailedResult = <T>(result: {
  ok: boolean;
  failure?: T;
}): result is { ok: false; failure: T } =>
  !result.ok && "failure" in result && result.failure !== undefined;

const hasFile = <T>(result: {
  ok: boolean;
  file?: T;
}): result is { ok: true; file: T } =>
  result.ok && "file" in result && result.file !== undefined;

const field = (body: FormData, name: string) => {
  const parsed = z.string().safeParse(body.get(name));

  return parsed.success ? parsed.data : "";
};

const fieldErrorsOf = (validation: z.ZodError) => {
  const errors: Record<string, string[]> = {};

  for (const issue of validation.issues) {
    const key = z.string().safeParse(issue.path[0]);

    if (!key.success) {
      continue;
    }

    const messages = errors[key.data] ?? [];
    messages.push(issue.message);
    errors[key.data] = messages;
  }

  return errors;
};

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [placement, weeks] = await Promise.all([
    getOwnPlacement({ actor }),
    listOwnWarWeeks({ actor }),
  ]);

  const weekStart = mondayOf(todayIso());

  const lastDay = z
    .object({ date: z.string() })
    .safeParse(weekDays(weekStart)[6]);

  return {
    form: {
      reportId: "",
      weekEnd: lastDay.success ? lastDay.data.date : weekStart,
      weekNumber: 1,
      weekStart,
    },
    placement: isOkResult(placement) ? placement.value : null,
    placementFailure: isFailedResult(placement) ? placement.failure : null,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    weeks: weeks.ok ? weeks.value : [],
  };
}) satisfies PageServerLoad;

export const actions = {
  submit: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();

    if (body.get("assignment") !== actor.assignmentId) {
      error(403, "The active role changed. Reopen the upload.");
    }

    const fields = {
      reportId: field(body, "reportId"),
      weekEnd: field(body, "weekEnd"),
      weekNumber: field(body, "weekNumber"),
      weekStart: field(body, "weekStart"),
    };

    const parsed = signedWarSchema.safeParse(fields);

    if (!parsed.success) {
      return fail(400, {
        error: "Check the week fields and try again.",
        errors: fieldErrorsOf(parsed.error),
        values: fields,
      } satisfies UploadFailure);
    }

    const upload = await readPdfFrom(body, "file");

    if (!hasFile(upload)) {
      const failure = uploadFailureSchema.safeParse(upload);

      return fail(400, {
        error: failure.success ? failure.data.message : "Choose one PDF file.",
        errors: {},
        values: fields,
      } satisfies UploadFailure);
    }

    const weeks = await listOwnWarWeeks({ actor });

    const existing = weeks.ok
      ? weeks.value.find(
          (week) =>
            week.weekStart === parsed.data.weekStart &&
            week.status === "in_review"
        )
      : undefined;

    if (existing) {
      return redirect(303, `/student/war/${existing.id}`);
    }

    const result = await submitSignedWar({
      actor,
      file: upload.file,
      reportId: null,
      weekEnd: parsed.data.weekEnd,
      weekNumber: parsed.data.weekNumber,
      weekStart: parsed.data.weekStart,
    });

    const submitted = submitResultSchema.safeParse(result);

    const submitFailure = (failure: OjtFailure) =>
      fail(ojtFailureStatus(failure), {
        error: failure.message,
        errors: {},
        values: fields,
      } satisfies UploadFailure);

    if (!submitted.success) {
      return submitFailure(fallbackFailure);
    }

    if (!submitted.data.ok) {
      return submitFailure(submitted.data.failure);
    }

    return redirect(303, `/student/war/${submitted.data.value.reportId}`);
  },
} satisfies Actions;
