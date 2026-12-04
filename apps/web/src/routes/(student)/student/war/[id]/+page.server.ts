import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import type { WarWeekDetail } from "#lib/ojt/views.js";
import { warDraftSchema } from "#lib/ojt/war-schema.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  deleteWarDraft,
  getOwnWarWeek,
  listOwnJournal,
  ojtFailureStatus,
  requireOjt,
  submitSignedWar,
} from "#lib/server/ojt/gateway.server.js";
import type { OjtResult } from "#lib/server/ojt/result.server.js";
import { readPdfUpload } from "#lib/server/ojt/upload.server.js";
import {
  draftFormFrom,
  persistWarDraft,
} from "#lib/server/ojt/war-draft.server.js";
import type { DraftOutcome } from "@/routes/(student)/student/war/draft-action.js";
import {
  draftErrors,
  draftFromForm,
  sameDraft,
} from "@/routes/(student)/student/war/draft-action.js";

import type { Actions, PageServerLoad } from "./$types";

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

const internalFailure = {
  code: "INTERNAL",
  message: "The request failed. Try again.",
} as const;

const warStatusSchema = z.enum([
  "draft",
  "hours_recorded",
  "in_review",
  "none",
  "returned",
]);

const weekDetail: (
  actor: Parameters<typeof getOwnWarWeek>[0]["actor"],
  reportId: string
) => Promise<OjtResult<WarWeekDetail>> = async (actor, reportId) => {
  const result = await getOwnWarWeek({ actor, reportId });

  if ("failure" in result) {
    return result;
  }

  const status = warStatusSchema.safeParse(result.value.status);

  if (!status.success) {
    return {
      failure: {
        code: "INTERNAL",
        message: "The weekly report holds an unknown status.",
      },
      ok: false,
    };
  }

  return { ok: true, value: { ...result.value, status: status.data } };
};

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const detail = requireOjt(await weekDetail(actor, params.id));

  const journal = await listOwnJournal({ actor });

  return {
    detail,
    form: draftFormFrom(detail),
    journal: journal.ok ? journal.value : [],
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

const readActor = async (locals: App.Locals, request: Request) => {
  const actor = await actorForRequest(locals.session, "student");
  const body = await request.formData();

  if (body.get("assignment") !== actor.assignmentId) {
    error(403, "The active role changed. Reopen the report.");
  }

  return { actor, body };
};

export const actions = {
  deleteDraft: async ({ locals, params }) => {
    const actor = await actorForRequest(locals.session, "student");
    const result = await deleteWarDraft({ actor, reportId: params.id });

    if ("failure" in result) {
      const parsedFailure = failureSchema.safeParse(result.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : internalFailure;

      return fail(ojtFailureStatus(failure), {
        error: failure.message,
      });
    }

    return {
      outcome: {
        kind: "deleted",
        reportId: params.id,
        status: "changed",
      } satisfies DraftOutcome,
    };
  },
  saveDraft: async ({ locals, params, request }) => {
    const { actor, body } = await readActor(locals, request);
    const values = { ...draftFromForm(body), reportId: params.id };

    const current = await weekDetail(actor, params.id);

    if (current.ok && sameDraft(draftFormFrom(current.value), values)) {
      return {
        outcome: {
          kind: "saved",
          reportId: params.id,
          status: "unchanged",
        } satisfies DraftOutcome,
      };
    }

    const parsed = warDraftSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        error: "Check the week before saving.",
        errors: draftErrors(parsed.error),
        values,
      });
    }

    const result = await persistWarDraft(actor, parsed.data);

    if ("failure" in result) {
      const parsedFailure = failureSchema.safeParse(result.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : internalFailure;

      return fail(ojtFailureStatus(failure), {
        error: failure.message,
        values,
      });
    }

    return {
      outcome: {
        kind: "saved",
        reportId: params.id,
        status: "changed",
      } satisfies DraftOutcome,
    };
  },
  uploadSigned: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const upload = await readPdfUpload(request, "file");

    if ("message" in upload) {
      return fail(400, { error: upload.message });
    }

    const detail = await weekDetail(actor, params.id);

    if (!detail.ok) {
      return fail(ojtFailureStatus(detail.failure), {
        error: detail.failure.message,
      });
    }

    const result = await submitSignedWar({
      actor,
      file: upload.file,
      reportId: params.id,
      weekEnd: detail.value.weekEnd,
      weekNumber: detail.value.weekNumber,
      weekStart: detail.value.weekStart,
    });

    if ("failure" in result) {
      const parsedFailure = failureSchema.safeParse(result.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : internalFailure;

      return fail(ojtFailureStatus(failure), {
        error: failure.message,
      });
    }

    return {
      outcome: {
        kind: "signed",
        reportId: params.id,
        status: "changed",
      } satisfies DraftOutcome,
    };
  },
} satisfies Actions;
