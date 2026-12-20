import type { Actor } from "@catalyst-v2/core/identity";
import {
  openRequirementTemplate,
  requirementTemplateParamsSchema,
} from "@catalyst-v2/core/requirements";
import { Option, Schema } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export type RequirementTemplateDownloadResult =
  | {
      ok: true;
      value: {
        fileName: string;
        storageKey: string;
      };
    }
  | {
      message: string;
      ok: false;
      status: 404 | 409 | 503;
    };

export const openRequirementTemplateDownload = async (
  actor: Actor,
  input: { requirement: string; version: string }
) => {
  const parsed = Schema.decodeOption(requirementTemplateParamsSchema)({
    requirement: input.requirement,
    version: input.version,
  });

  if (Option.isNone(parsed)) {
    return {
      message: "Template not found.",
      ok: false,
      status: 404,
    } satisfies RequirementTemplateDownloadResult;
  }

  const result = await runServerEffect(
    openRequirementTemplate({
      actor,
      requirementSlug: parsed.value.requirement,
      versionNo: parsed.value.version,
    })
  );

  if (result.ok) {
    return {
      ok: true,
      value: {
        fileName: result.value.fileName,
        storageKey: result.value.storageKey,
      },
    } satisfies RequirementTemplateDownloadResult;
  }

  const failure = diagnose(result.error);

  if (failure.code === "NOT_FOUND" || failure.code === "VALIDATION") {
    return {
      message:
        failure.code === "NOT_FOUND" ? "Template not found." : failure.message,
      ok: false,
      status: 404,
    } satisfies RequirementTemplateDownloadResult;
  }

  if (failure.code === "CONFLICT") {
    return {
      message: failure.message,
      ok: false,
      status: 409,
    } satisfies RequirementTemplateDownloadResult;
  }

  return {
    message: "Could not prepare the document download.",
    ok: false,
    status: 503,
  } satisfies RequirementTemplateDownloadResult;
};
