import {
  listOjtTemplates,
  ojtTemplateKinds,
  ojtTemplateLabels,
  readSectionContexts,
} from "@catalyst-v2/core/placements";
import { fail } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { publishSectionTemplate } from "#lib/server/ojt/adviser.server.ts";
import { readPdfFrom } from "#lib/server/ojt/upload.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const textOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value.trim();
};

export const load = (async ({ locals }) => {
  const { account, actor } = await loadRoleHome(locals.session, "adviser");

  const [templatesResult, sectionsResult] = await Promise.all([
    runServerEffect(listOjtTemplates({ actor })),
    runServerEffect(readSectionContexts({ actor })),
  ]);

  let error: string | null = null;

  if (!templatesResult.ok) {
    error = diagnose(templatesResult.error).message;
  } else if (!sectionsResult.ok) {
    error = diagnose(sectionsResult.error).message;
  }

  return {
    account,
    error,
    kinds: ojtTemplateKinds.map((kind) => ({
      label: ojtTemplateLabels[kind],
      value: kind,
    })),
    sections: sectionsResult.ok
      ? sectionsResult.value.map((section) => ({
          id: section.id,
          label: `${section.programCode} · ${section.termCode} · ${section.code}`,
          studentCount: section.studentCount,
        }))
      : [],
    templates: templatesResult.ok
      ? templatesResult.value.map((row) => ({
          fileName: row.document.fileName,
          href: `/adviser/templates/file/${row.kind}`,
          instructions: row.instructions,
          kind: row.kind,
          label: row.label,
          publishedAt: row.publishedAt,
          sizeBytes: row.document.sizeBytes,
          version: row.version,
        }))
      : [],
  };
}) satisfies PageServerLoad;

export const actions = {
  publish: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const upload = await readPdfFrom(formData, "file");

    if (!upload.ok || upload.file === undefined) {
      return fail(400, {
        action: "publish",
        error: upload.ok ? "Choose one PDF file." : upload.message,
      });
    }

    const kind = textOf(formData, "kind");
    const sectionCourseId = textOf(formData, "sectionCourseId");
    const instructions = textOf(formData, "instructions");

    const result = await publishSectionTemplate({
      actor,
      file: upload.file,
      instructions,
      kind,
      sectionCourseId,
    });

    if (!result.ok) {
      return fail(result.failure.status ?? 400, {
        action: "publish",
        error: result.failure.message,
      });
    }

    const templateKind = ojtTemplateKinds.find(
      (candidate) => candidate === kind
    );

    const label =
      templateKind === undefined ? kind : ojtTemplateLabels[templateKind];

    return {
      action: "publish",
      message: `The updated ${label} was published for the selected section course.`,
    };
  },
} satisfies Actions;
