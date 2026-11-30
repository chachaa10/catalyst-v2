import { listCourses, updateCourseHours } from "@catalyst-v2/core/academics";
import { error, fail } from "@sveltejs/kit";
import type { ErrorStatus } from "sveltekit-superforms";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { loadCan, requirePermission } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";
import { courseHoursSchema } from "./schema.js";

const entry = feedback.saveOjtHours;

export const load = (async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "course",
    targetType: "course",
  });

  const result = await runServerEffect(listCourses({ actor }));

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }

  const can = await loadCan(actor);

  return {
    canUpdate: can("course", "update"),
    courses: result.value,
    form: await superValidate({ hours: 1, id: "" }, zod4(courseHoursSchema), {
      errors: false,
    }),
  };
}) satisfies PageServerLoad;

export const actions = {
  saveHours: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await superValidate(request, zod4(courseHoursSchema));

    await requirePermission({
      action: "update",
      actor,
      resource: "course",
      targetId: form.data.id,
      targetType: "course",
    });

    if (!form.valid) {
      return fail(400, { form, saved: false });
    }

    const result = await runServerEffect(
      updateCourseHours({
        actor,
        hours: form.data.hours,
        id: form.data.id,
      })
    );

    if (!result.ok) {
      return message(
        form,
        fill(entry.failure, { reason: appErrorMessage(result.error) }),
        { status: appErrorStatus(result.error) as ErrorStatus }
      );
    }

    return { form, saved: true };
  },
} satisfies Actions;
