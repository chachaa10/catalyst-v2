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
import { Effect } from "effect";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ params, request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  const result = await runServerEffect(
    Effect.all(
      {
        advisers: listAdvisers({ actor }),
        course: getSectionCourse({ actor, id: params.id }),
      },
      { concurrency: "unbounded" }
    )
  );

  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }

  const { advisers, course } = result.value;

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

    const result = await runServerEffect(
      archiveSectionCourse({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        message: appErrorMessage(result.error),
      });
    }

    redirect(303, `/admin/section-courses/${params.id}`);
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

    const result = await runServerEffect(
      reassignAdviser({ ...reassignForm.data, actor, id: params.id })
    );

    if (!result.ok) {
      return message(reassignForm, appErrorMessage(result.error), {
        status: 400,
      });
    }

    redirect(303, `/admin/section-courses/${params.id}`);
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

    const result = await runServerEffect(
      restoreSectionCourse({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        message: appErrorMessage(result.error),
      });
    }

    redirect(303, `/admin/section-courses/${params.id}`);
  },
} satisfies Actions;
