import { listCourses, updateCourseHours } from "@catalyst-v2/core/academics";
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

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

const field = (form: FormData, name: string) => String(form.get(name) ?? "");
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
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  saveHours: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const values = {
      hours: field(form, "hours"),
      id: field(form, "id"),
    };
    const parsed = courseHoursSchema.safeParse({
      hours: values.hours,
      id: values.id,
    });

    await requirePermission({
      action: "update",
      actor,
      resource: "course",
      targetId: values.id,
      targetType: "course",
    });

    if (!parsed.success) {
      return fail(400, {
        error: fill(entry.failure, {
          reason: parsed.error.issues[0]?.message ?? "Enter the hours.",
        }),
        errors: z.flattenError(parsed.error).fieldErrors,
        values,
      });
    }

    // A repeat of the saved value is an unchanged outcome. It writes no audit
    // row and asks the client to leave the cached list alone.
    const current = await runServerEffect(listCourses({ actor }));
    if (current.ok) {
      const row = current.value.find((course) => course.id === parsed.data.id);
      if (row?.defaultHours === parsed.data.hours) {
        return {
          hours: parsed.data.hours,
          id: parsed.data.id,
          unchanged: true,
        };
      }
    }

    const result = await runServerEffect(
      updateCourseHours({
        actor,
        hours: parsed.data.hours,
        id: parsed.data.id,
      })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(entry.failure, { reason: appErrorMessage(result.error) }),
        errors: undefined,
        values,
      });
    }

    return {
      hours: parsed.data.hours,
      id: parsed.data.id,
      message: entry.success,
      unchanged: false,
    };
  },
} satisfies Actions;
