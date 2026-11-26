import {
  archiveRecordSchema,
  archiveSection,
  getSection,
  restoreRecordSchema,
  restoreSection,
  updateSection,
  updateSectionSchema,
} from "@catalyst-v2/core/academics";
import { error, fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "../../../../lib/feedback/register.js";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import type { Actions, PageServerLoad } from "./$types";

/**
 * The register holds one row for the section form. Archive and restore have no
 * row of their own, so they report the save text with the error in its slot.
 */
const entry = feedback.saveSection;

const saveFailed = (status: number, reason: string) => {
  const text = fill(entry.failure, { "field error": reason });
  return fail(status, { announce: text, message: text });
};

export const load = (async ({ params, request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);

  const result = await runServerEffect(getSection({ actor, id: params.id }));

  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }

  const section = result.value;

  if (!section) {
    error(404, "Section not found.");
  }

  return {
    actor,
    notice: url.searchParams.get("notice") === null ? null : entry.success,
    section,
    updateForm: await superValidate(
      { code: section.code },
      zod4(updateSectionSchema)
    ),
    user,
  };
}) satisfies PageServerLoad;

export const actions = {
  archive: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const parsed = archiveRecordSchema.safeParse({
      reason: String(form.get("reason") ?? ""),
    });
    if (!parsed.success) {
      return saveFailed(
        400,
        parsed.error.issues[0]?.message ?? "Enter a reason."
      );
    }

    const result = await runServerEffect(
      archiveSection({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return saveFailed(
        appErrorStatus(result.error),
        appErrorMessage(result.error)
      );
    }

    redirect(303, `/admin/sections/${params.id}?notice=saved`);
  },
  restore: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const parsed = restoreRecordSchema.safeParse({
      reason: String(form.get("reason") ?? "Restored by an admin."),
    });
    if (!parsed.success) {
      return saveFailed(
        400,
        parsed.error.issues[0]?.message ?? "Check the reason."
      );
    }

    const result = await runServerEffect(
      restoreSection({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return saveFailed(
        appErrorStatus(result.error),
        appErrorMessage(result.error)
      );
    }

    redirect(303, `/admin/sections/${params.id}?notice=saved`);
  },
  update: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await superValidate(request, zod4(updateSectionSchema));
    if (!form.valid) {
      return fail(400, { announce: undefined, form, notice: undefined });
    }

    const result = await runServerEffect(
      updateSection({ ...form.data, actor, id: params.id })
    );

    if (!result.ok) {
      return message(
        form,
        fill(entry.failure, { "field error": appErrorMessage(result.error) }),
        { status: 400 }
      );
    }

    redirect(303, `/admin/sections/${params.id}?notice=saved`);
  },
} satisfies Actions;
