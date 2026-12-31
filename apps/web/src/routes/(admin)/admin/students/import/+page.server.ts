import { listTerms } from "@catalyst-v2/core/academics";
import {
  importStudents,
  maxCsvBytes,
  previewStudentImport,
  studentImportTemplate,
} from "@catalyst-v2/core/students";
import type {
  ImportClassificationCounts,
  ImportFormat,
} from "@catalyst-v2/core/students";
import { fail } from "@sveltejs/kit";

import type { StudentImportRow } from "#lib/features/users/student-import-presentation.ts";
import { failWith, readOf, textOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

interface ImportActionResult {
  activationJobs?: number | undefined;
  classifications?: ImportClassificationCounts | undefined;
  error?: string | undefined;
  gateReason?: string | null | undefined;
  newSections?: readonly string[] | undefined;
  previewDigest?: string | undefined;
  requiresSectionConfirmation?: boolean | undefined;
  rows?: readonly StudentImportRow[] | undefined;
  saved?: boolean | undefined;
  sectionsCreated?: readonly string[] | undefined;
  termCode?: string | undefined;
}

const xlsxExtension = /\.xlsx$/iu;

const formatOf = (file: File) =>
  xlsxExtension.test(file.name) ||
  file.type ===
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    ? "xlsx"
    : "csv";

const uploadOf = async (formData: FormData) => {
  const file = formData.get("file");

  if (!(file instanceof File) || file.name === "") {
    return { error: "Choose a CSV or XLSX file.", ok: false as const };
  }

  if (file.size === 0) {
    return { error: "The file is empty.", ok: false as const };
  }

  if (file.size > maxCsvBytes) {
    return { error: "The file is too large.", ok: false as const };
  }

  const format: ImportFormat = formatOf(file);

  const content =
    format === "xlsx"
      ? new Uint8Array(await file.arrayBuffer())
      : await file.text();

  const termCode = textOf(formData, "termCode");

  if (termCode === "") {
    return { error: "Select the academic term.", ok: false as const };
  }

  return { content, format, ok: true as const, termCode };
};

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const result = await runServerEffect(
    listTerms({ actor, search: "", state: "" })
  );

  const terms = readOf(result);

  const options = terms.ok
    ? terms.value.map((term) => ({ code: term.code, label: term.name }))
    : [];

  return options.length > 0 ? { terms: options } : {};
}) satisfies PageServerLoad;

export const actions = {
  preview: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();
    const uploaded = await uploadOf(formData);

    if (!uploaded.ok) {
      return fail(400, { error: uploaded.error });
    }

    const result = await runServerEffect(
      previewStudentImport({
        actor,
        content: uploaded.content,
        format: uploaded.format,
        termCode: uploaded.termCode,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    const response: ImportActionResult = {
      error: undefined,
      gateReason: result.value.gateReason,
      newSections: result.value.newSections,
      previewDigest: result.value.digest,
      requiresSectionConfirmation: result.value.requiresSectionConfirmation,
      rows: result.value.rows,
      saved: false,
      termCode: uploaded.termCode,
    };

    return response;
  },
  save: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();
    const uploaded = await uploadOf(formData);

    if (!uploaded.ok) {
      return fail(400, { error: uploaded.error });
    }

    const confirmation = textOf(formData, "confirmSections") === "true";
    const activationMode = textOf(formData, "activationMode") === "deferred";

    const releaseAt = activationMode
      ? new Date(Date.now() + 86_400_000)
      : undefined;

    const result = await runServerEffect(
      importStudents({
        actor,
        confirmSections: confirmation,
        content: uploaded.content,
        format: uploaded.format,
        previewDigest: textOf(formData, "previewDigest"),
        releaseAt,
        termCode: uploaded.termCode,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    const response: ImportActionResult = {
      activationJobs: result.value.activationJobs,
      classifications: result.value.classifications,
      error: undefined,
      gateReason: result.value.gateReason,
      newSections: result.value.newSections,
      rows: result.value.rows,
      saved: result.value.committed,
      sectionsCreated: result.value.sectionsCreated,
      termCode: uploaded.termCode,
    };

    return response;
  },
  template: async ({ request, url }) => {
    await requireAdmin(request.headers);

    const format: ImportFormat =
      url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";

    const template = studentImportTemplate(format);

    return new Response(template.bytes, {
      headers: {
        "content-disposition": `attachment; filename="${template.filename}"`,
        "content-type": template.contentType,
      },
    });
  },
} satisfies Actions;
