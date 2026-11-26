import {
  importCsvSchema,
  importStudents,
  previewStudentImport,
} from "@catalyst-v2/core/students";
import { fail } from "@sveltejs/kit";
import { superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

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

export const load: PageServerLoad = async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);
  const can = await loadCan(actor);
  return {
    canImport: can("student", "import"),
    form: await superValidate(zod4(importCsvSchema)),
  };
};

export const actions: Actions = {
  /** Read the file and report the row errors. No row is written. */
  preview: async ({ request }) => {
    const form = await superValidate(request, zod4(importCsvSchema));
    if (!form.valid) {
      return fail(400, { announce: null, form, notice: null, preview: null });
    }
    const { actor } = await requireAdmin(request.headers);
    const result = await runServerEffect(
      previewStudentImport({ actor, csv: form.data.csv })
    );
    if (!result.ok) {
      const text = feedback.previewRows.failure;
      return fail(appErrorStatus(result.error), {
        announce: text,
        form,
        notice: { text, tone: "error" as const },
        preview: null,
      });
    }
    const counts = [result.value.valid, result.value.failed];
    return {
      announce: fillCounts(feedback.previewRows.announce, counts),
      form,
      notice: {
        text: fillCounts(feedback.previewRows.success, counts),
        tone: "info" as const,
      },
      preview: result.value,
    };
  },

  /** Write the valid rows. Each row waits for the account action. */
  save: async ({ request }) => {
    const form = await superValidate(request, zod4(importCsvSchema));
    if (!form.valid) {
      return fail(400, { announce: null, form, notice: null, result: null });
    }
    const { actor } = await requireAdmin(request.headers);
    const result = await runServerEffect(
      importStudents({ actor, csv: form.data.csv })
    );
    if (!result.ok) {
      const text = fill(feedback.saveValidRows.failure, {
        reason: appErrorMessage(result.error),
      });
      return fail(appErrorStatus(result.error), {
        announce: text,
        form,
        notice: { text, tone: "error" as const },
        result: null,
      });
    }
    const counts = [result.value.created, result.value.failed];
    return {
      announce: fillCounts(feedback.saveValidRows.announce, counts),
      form,
      notice: {
        text: fillCounts(feedback.saveValidRows.success, counts),
        tone: "success" as const,
      },
      result: result.value,
    };
  },
};
