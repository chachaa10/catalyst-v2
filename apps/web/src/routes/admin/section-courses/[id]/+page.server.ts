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

import { feedback, fill } from "../../../../lib/feedback/register.js";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import type { Actions, PageServerLoad } from "./$types";

const entry = feedback.changeAdviser;

/**
 * The register holds no archive or restore row for a section course. The save
 * row of the same screen is the closest row, so the reason takes its field slot.
 */
const saveFailed = (status: number, reason: string) => {
  const text = fill(feedback.saveSectionCourse.failure, {
    "field error": reason,
  });
  return fail(status, { announce: text, message: text });
};

/** The notice text of a redirect back to the section course. */
const noticeText = (kind: string | null, adviserName: string) => {
  if (kind === null) {
    return null;
  }
  if (kind === "reassigned") {
    return fill(entry.success, { name: adviserName });
  }
  return feedback.saveSectionCourse.success;
};

export const load = (async ({ params, request, url }) => {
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

  const notice = noticeText(url.searchParams.get("notice"), course.adviserName);

  return {
    actor,
    advisers,
    course,
    notice,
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
      return saveFailed(
        400,
        parsed.error.issues[0]?.message ?? "Enter a reason."
      );
    }

    const result = await runServerEffect(
      archiveSectionCourse({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return saveFailed(
        appErrorStatus(result.error),
        appErrorMessage(result.error)
      );
    }

    redirect(303, `/admin/section-courses/${params.id}?notice=archived`);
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
      return message(
        reassignForm,
        fill(entry.failure, { reason: appErrorMessage(result.error) }),
        { status: 400 }
      );
    }

    redirect(303, `/admin/section-courses/${params.id}?notice=reassigned`);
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
      restoreSectionCourse({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return saveFailed(
        appErrorStatus(result.error),
        appErrorMessage(result.error)
      );
    }

    redirect(303, `/admin/section-courses/${params.id}?notice=restored`);
  },
} satisfies Actions;
