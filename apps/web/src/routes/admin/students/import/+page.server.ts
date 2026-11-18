import {
  importCsvSchema,
  importStudents,
  previewStudentImport,
} from "@catalyst-v2/core/students";
import { fail } from "@sveltejs/kit";
import { superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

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
      return fail(400, { form });
    }
    const { actor } = await requireAdmin(request.headers);
    const result = await runServerEffect(
      previewStudentImport({ actor, csv: form.data.csv })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        failed: appErrorMessage(result.error),
        form,
      });
    }
    return { form, preview: result.value };
  },

  /** Write the valid rows. Each row waits for the account action. */
  save: async ({ request }) => {
    const form = await superValidate(request, zod4(importCsvSchema));
    if (!form.valid) {
      return fail(400, { form });
    }
    const { actor } = await requireAdmin(request.headers);
    const result = await runServerEffect(
      importStudents({ actor, csv: form.data.csv })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        failed: appErrorMessage(result.error),
        form,
      });
    }
    return { form, result: result.value };
  },
};
