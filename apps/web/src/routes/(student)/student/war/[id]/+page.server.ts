import { error, fail } from "@sveltejs/kit";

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
import { readPdfUpload } from "#lib/server/ojt/upload.server.js";
import {
  draftFormFrom,
  persistWarDraft,
} from "#lib/server/ojt/war-draft.server.js";

import type { DraftOutcome } from "../draft-action.js";
import { draftErrors, draftFromForm, sameDraft } from "../draft-action.js";
import type { Actions, PageServerLoad } from "./$types";

/**
 * Cache policy: load owns the first detail read. The journal selector and the
 * draft values are part of that read. Later mutations refresh the scoped week
 * list and this page through the action response.
 */
export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const detail = requireOjt(
    await getOwnWarWeek({ actor, reportId: params.id })
  );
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

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        error: result.failure.message,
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

    // Existing drafts can predate current validation rules. A true no-op
    // remains a no-op even when the saved draft would not pass today's schema.
    const current = await getOwnWarWeek({ actor, reportId: params.id });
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
    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        error: result.failure.message,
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

    if (!upload.ok) {
      return fail(400, { error: upload.message });
    }

    const detail = await getOwnWarWeek({ actor, reportId: params.id });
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

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        error: result.failure.message,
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
