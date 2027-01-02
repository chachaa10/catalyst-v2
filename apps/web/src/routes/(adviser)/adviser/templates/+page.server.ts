import { publishAdviserTemplateFormSchema } from "@catalyst-v2/core/ojt-records";
import { isOjtTemplateKind } from "@catalyst-v2/core/placements";
import { fail } from "@sveltejs/kit";
import { Schema } from "effect";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import {
  failureOf,
  formValuesOf,
  templatePublishLabels,
} from "#lib/server/adviser/forms.server.ts";
import { loadAdviserTemplates } from "#lib/server/adviser/work-records.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { publishSectionTemplate } from "#lib/server/ojt/adviser.server.ts";
import { readPdfFrom } from "#lib/server/ojt/upload.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { account, actor } = await loadRoleHome(locals.session, "adviser");

  const deferred = (async () => await loadAdviserTemplates(actor))();

  return {
    account,
    deferred,
  };
}) satisfies PageServerLoad;

export const actions = {
  publish: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(publishAdviserTemplateFormSchema, {
        errors: "all",
      })(formValuesOf(formData))
    );

    if (!decoded.ok) {
      return failureOf(decoded.error, "publish", templatePublishLabels);
    }

    const { instructions, kind, sectionCourseId, variant } = decoded.value;

    if (!isOjtTemplateKind(kind)) {
      return fail(400, {
        action: "publish",
        error: "Choose one of the school forms.",
        fieldErrors: { kind: "Choose one of the school forms." },
      });
    }

    const upload = await readPdfFrom(formData, "file");

    if (!upload.ok || upload.file === undefined) {
      const message = upload.ok ? "Choose one PDF file." : upload.message;

      return fail(400, {
        action: "publish",
        error: message,
        fieldErrors: { file: message },
      });
    }

    const selectedVariant =
      kind === "endorsement_letter" ? (variant ?? null) : null;

    const result = await publishSectionTemplate({
      actor,
      file: upload.file,
      instructions,
      kind,
      sectionCourseId,
      variant: selectedVariant,
    });

    if (!result.ok) {
      return failureOf(result.failure, "publish", templatePublishLabels);
    }

    return {
      action: "publish",
      message: `Published version ${result.value.version} of the ${result.value.label} template. The current template for that section was replaced.`,
      target: `${kind}:${selectedVariant ?? ""}`,
    };
  },
} satisfies Actions;
