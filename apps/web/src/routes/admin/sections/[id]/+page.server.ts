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
    return { actor, section, user };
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
    const form = await request.formData();
    const values = { code: String(form.get("code") ?? "") };
    const parsed = updateSectionSchema.safeParse(values);
    if (!parsed.success) {
      return fail(400, {
        message: parsed.error.issues[0]?.message ?? "Enter a section code.",
        values,
      });
    }
    try {
      await runtime.runPromise(
        updateSection({ ...parsed.data, actor, id: params.id })
      );
      redirect(303, `/admin/sections/${params.id}`);
    } catch (error_) {
      return fail(appErrorStatus(error_), {
        message: appErrorMessage(error_),
        values,
      });
    }
  },
} satisfies Actions;
