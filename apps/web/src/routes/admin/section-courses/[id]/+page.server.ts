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
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

interface FormError<V> {
  error: string | null;
  errors?: Partial<Record<keyof V, string[]>>;
  values?: V;
}

const field = (form: FormData, name: string) => {
  const value = form.get(name);

  return value instanceof Blob ? "" : (value ?? "");
};

const loadResultSchema = z.object({
  advisers: z.array(
    z.object({ email: z.string(), id: z.string(), name: z.string() })
  ),
  course: z
    .object({
      adviserId: z
        .string()
        .nullable()
        .transform((id) => id ?? ""),
      adviserName: z.string(),
      archivedAt: z.coerce.date().nullable(),
      courseCode: z.string(),
      courseName: z.string(),
      id: z.string(),
      programCode: z.string(),
      sectionCode: z.string(),
      sectionId: z.string(),
      studentCount: z.number(),
      students: z.array(z.object({ name: z.string(), studentId: z.string() })),
      termCode: z.string(),
    })
    .nullable(),
});

const entry = feedback.changeAdviser;

const saveFailed = (status: number, reason: string) => {
  const text = fill(feedback.saveSectionCourse.failure, {
    "field error": reason,
  });

  return fail(status, { announce: text, message: text });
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

  const loaded = loadResultSchema.parse(result.value);
  const { advisers, course } = loaded;

  if (!course) {
    error(404, "Section course not found.");
  }

  return {
    actor,
    advisers,
    course,
    user,
    values: {
      adviserId: course.adviserId ?? "",
      reason: "",
    },
    notice: url.searchParams.get("notice"),
  };
}) satisfies PageServerLoad;

export const actions = {
  archive: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();

    const parsed = archiveRecordSchema.safeParse({
      reason: field(form, "reason"),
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

    return redirect(303, `/admin/section-courses/${params.id}?notice=archived`);
  },

  reassign: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();

    const values = {
      adviserId: field(form, "adviserId"),
      reason: field(form, "reason"),
    };

    const parsed = reassignAdviserSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        error: null,
        errors: z.flattenError(parsed.error).fieldErrors,
        values,
      } satisfies FormError<typeof values>);
    }

    if (parsed.data.adviserId === (await currentAdviser(request, params.id))) {
      return fail(400, {
        error: "The adviser is already assigned. No change was made.",
        errors: undefined,
        values,
      } satisfies FormError<typeof values>);
    }

    const result = await runServerEffect(
      reassignAdviser({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(entry.failure, { reason: appErrorMessage(result.error) }),
        errors: undefined,
        values,
      } satisfies FormError<typeof values>);
    }

    return redirect(
      303,
      `/admin/section-courses/${params.id}?notice=reassigned`
    );
  },

  restore: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();

    const parsed = restoreRecordSchema.safeParse({
      reason: field(form, "reason") || "Restored by an admin.",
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

    return redirect(303, `/admin/section-courses/${params.id}?notice=restored`);
  },
} satisfies Actions;

const currentAdviser = async (request: Request, id: string) => {
  const { actor } = await requireAdmin(request.headers);
  const result = await runServerEffect(getSectionCourse({ actor, id }));

  return result.ok ? (result.value?.adviserId ?? "") : "";
};
