import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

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

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const detail = requireOjt(
    await getOwnWarWeek({ actor, reportId: params.id })
  );
  const journal = await listOwnJournal({ actor });

  return {
    detail,
    form: await superValidate(draftFormFrom(detail), zod4(warDraftSchema), {
      errors: false,
    }),
    journal: journal.ok ? journal.value : [],
  };
}) satisfies PageServerLoad;

export const actions = {
  deleteDraft: async ({ locals, params }) => {
    const actor = await actorForRequest(locals.session, "student");
    const result = await deleteWarDraft({ actor, reportId: params.id });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    redirect(303, "/student/war");
  },
  saveDraft: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const form = await superValidate(request, zod4(warDraftSchema));

    if (!form.valid) {
      return fail(400, { form });
    }

    const result = await persistWarDraft(actor, {
      ...form.data,
      reportId: params.id,
    });

    if (!result.ok) {
      return message(form, result.failure.message, {
        status: ojtFailureStatus(result.failure) as ErrorStatus,
      });
    }

    return { form };
  },
  uploadSigned: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const upload = await readPdfUpload(request, "file");

    if (!upload.ok) {
      return fail(400, { message: upload.message });
    }

    const detail = await getOwnWarWeek({ actor, reportId: params.id });
    if (!detail.ok) {
      return fail(ojtFailureStatus(detail.failure), {
        message: detail.failure.message,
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
        message: result.failure.message,
      });
    }

    return {
      notice: "The signed report is in review. The adviser checks it next.",
    };
  },
} satisfies Actions;
