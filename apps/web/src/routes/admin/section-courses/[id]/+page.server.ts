import {
  archiveRecordSchema,
  archiveSectionCourse,
  getSectionCourse,
  listAdvisers,
  reassignAdviser,
  reassignAdviserSchema,
  restoreRecordSchema,
  restoreSectionCourse,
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
    const [advisers, course] = await Promise.all([
      runtime.runPromise(listAdvisers({ actor })),
      runtime.runPromise(getSectionCourse({ actor, id: params.id })),
    ]);
    if (!course) {
      error(404, "Section course not found.");
    }
    return {
      actor,
      advisers,
      course,
      reassignForm: await superValidate(
        { adviserId: course.adviserId ?? "", reason: "" },
        zod4(reassignAdviserSchema)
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
        archiveSectionCourse({ ...parsed.data, actor, id: params.id })
      );
      redirect(303, `/admin/section-courses/${params.id}`);
    } catch (error_) {
      return fail(appErrorStatus(error_), { message: appErrorMessage(error_) });
    }
  },
  reassign: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const reassignForm = await superValidate(
      request,
      zod4(reassignAdviserSchema)
    );
    if (!reassignForm.valid) {
      return fail(400, { reassignForm });
    }
    try {
      await runtime.runPromise(
        reassignAdviser({ ...reassignForm.data, actor, id: params.id })
      );
      redirect(303, `/admin/section-courses/${params.id}`);
    } catch (error_) {
      return message(reassignForm, appErrorMessage(error_), { status: 400 });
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
        restoreSectionCourse({ ...parsed.data, actor, id: params.id })
      );
      redirect(303, `/admin/section-courses/${params.id}`);
    } catch (error_) {
      return fail(appErrorStatus(error_), { message: appErrorMessage(error_) });
    }
  },
} satisfies Actions;
