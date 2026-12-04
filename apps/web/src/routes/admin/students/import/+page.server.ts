import {
  importCsvSchema,
  importStudents,
  previewStudentImport,
} from "@catalyst-v2/core/students";
import { fail } from "@sveltejs/kit";
import { z } from "zod";

import { fillCounts } from "#lib/feedback/counts.ts";
import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { loadCan } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";

const field = (form: FormData, name: string) => {
  const value = z.string().safeParse(form.get(name));

  return value.success ? value.data : "";
};

export const load: PageServerLoad = async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);
  const can = loadCan(actor);

  return {
    canImport: can("student", "import"),
    values: { csv: "" },
  };
};

export const actions: Actions = {
  preview: async ({ request }) => {
    const form = await request.formData();
    const values = { csv: field(form, "csv") };
    const parsed = importCsvSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        announce: null,
        error: null,
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
        preview: null,
        values,
      });
    }

    const { actor } = await requireAdmin(request.headers);

    const result = await runServerEffect(
      previewStudentImport({ actor, csv: parsed.data.csv })
    );

    if (!result.ok) {
      const text = feedback.previewRows.failure;

      return fail(appErrorStatus(result.error), {
        announce: text,
        notice: { text, tone: "error" as const },
        preview: null,
        values,
      });
    }

    const counts = [result.value.valid, result.value.failed];

    return {
      announce: fillCounts(feedback.previewRows.announce, counts),
      notice: {
        text: fillCounts(feedback.previewRows.success, counts),
        tone: "info" as const,
      },
      preview: result.value,
      values,
    };
  },

  save: async ({ request }) => {
    const form = await request.formData();
    const values = { csv: field(form, "csv") };
    const parsed = importCsvSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        announce: null,
        error: null,
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
        result: null,
        values,
      });
    }

    const { actor } = await requireAdmin(request.headers);

    const result = await runServerEffect(
      importStudents({ actor, csv: parsed.data.csv })
    );

    if (!result.ok) {
      const text = fill(feedback.saveValidRows.failure, {
        reason: appErrorMessage(result.error),
      });

      return fail(appErrorStatus(result.error), {
        announce: text,
        notice: { text, tone: "error" as const },
        result: null,
        values,
      });
    }

    const counts = [result.value.created, result.value.failed];

    return {
      announce: fillCounts(feedback.saveValidRows.announce, counts),
      notice: {
        text: fillCounts(feedback.saveValidRows.success, counts),
        tone: "success" as const,
      },
      result: result.value,
      values,
    };
  },
};
