import {
  importStudents,
  maxCsvBytes,
  previewStudentImport,
} from "@catalyst-v2/core/students";
import { fail } from "@sveltejs/kit";

import { failWith } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const csvOf = async (formData: FormData) => {
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return { error: "Choose a CSV file.", ok: false as const };
  }

  if (file.size === 0) {
    return { error: "The file is empty.", ok: false as const };
  }

  if (file.size > maxCsvBytes) {
    return { error: "The file is too large.", ok: false as const };
  }

  const csv = await file.text();

  return { csv, ok: true as const };
};

export const load = (async ({ parent }) => {
  await parent();

  return {};
}) satisfies PageServerLoad;

export const actions = {
  preview: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const uploaded = await csvOf(formData);

    if (!uploaded.ok) {
      return fail(400, { error: uploaded.error });
    }

    const result = await runServerEffect(
      previewStudentImport({ actor, csv: uploaded.csv })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    return { error: undefined, rows: result.value.rows, saved: false };
  },
  save: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const uploaded = await csvOf(formData);

    if (!uploaded.ok) {
      return fail(400, { error: uploaded.error });
    }

    const result = await runServerEffect(
      importStudents({ actor, csv: uploaded.csv })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    return { error: undefined, rows: result.value.rows, saved: true };
  },
} satisfies Actions;
