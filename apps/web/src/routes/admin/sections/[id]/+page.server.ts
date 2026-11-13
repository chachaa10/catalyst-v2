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

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ params, request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  try {
    const section = await runtime.runPromise(
      getSection({ actor, id: params.id })
    );
    if (!section) {
      error(404, "Section not found.");
    }
    return {
      actor,
      section,
      updateForm: await superValidate(
        { code: section.code },
        zod4(updateSectionSchema)
      ),
      user,
    };
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;

export const actions = {
  archive: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const parsed = archiveRecordSchema.safeParse({
      reason: String(form.get("reason") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        message: parsed.error.issues[0]?.message ?? "Enter a reason.",
      });
    }
    try {
      await runtime.runPromise(
        archiveSection({ ...parsed.data, actor, id: params.id })
      );
      redirect(303, `/admin/sections/${params.id}`);
    } catch (error_) {
      return fail(appErrorStatus(error_), { message: appErrorMessage(error_) });
    }
  },
  restore: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const parsed = restoreRecordSchema.safeParse({
      reason: String(form.get("reason") ?? "Restored by an admin."),
    });
    if (!parsed.success) {
      return fail(400, {
        message: parsed.error.issues[0]?.message ?? "Check the reason.",
      });
    }
    try {
      await runtime.runPromise(
        restoreSection({ ...parsed.data, actor, id: params.id })
      );
      redirect(303, `/admin/sections/${params.id}`);
    } catch (error_) {
      return fail(appErrorStatus(error_), { message: appErrorMessage(error_) });
    }
  },
  update: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await superValidate(request, zod4(updateSectionSchema));
    if (!form.valid) {
      return fail(400, { form });
    }
    try {
      await runtime.runPromise(
        updateSection({ ...form.data, actor, id: params.id })
      );
      redirect(303, `/admin/sections/${params.id}`);
    } catch (error_) {
      return message(form, appErrorMessage(error_), { status: 400 });
    }
  },
} satisfies Actions;
