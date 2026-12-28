import type { Actor } from "@catalyst-v2/core/identity";
import {
  isOjtTemplateKind,
  isOjtTemplateVariant,
  openOjtTemplate,
} from "@catalyst-v2/core/placements";
import type { OjtTemplateVariant } from "@catalyst-v2/core/placements";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export type TemplateDownloadResult =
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

export const openTemplateDownload = async (
  actor: Actor,
  kind: string,
  rawVariant?: string | null
) => {
  if (!isOjtTemplateKind(kind)) {
    return {
      message: "Template not found.",
      ok: false,
      status: 404,
    } satisfies TemplateDownloadResult;
  }

  const rawValue = rawVariant?.trim() ?? "";
  let variant: OjtTemplateVariant | null = null;

  if (rawValue.length > 0) {
    if (!isOjtTemplateVariant(rawValue)) {
      return {
        message: "Template not found.",
        ok: false,
        status: 404,
      } satisfies TemplateDownloadResult;
    }

    variant = rawValue;
  }

  const input = {
    actor,
    kind,
    ...(variant === null ? undefined : { variant }),
  };

  const result = await runServerEffect(openOjtTemplate(input));

  if (result.ok) {
    return {
      ok: true,
      value: {
        fileName: result.value.fileName,
        storageKey: result.value.storageKey,
      },
    } satisfies TemplateDownloadResult;
  }

  const failure = diagnose(result.error);

  if (failure.code === "NOT_FOUND" || failure.code === "VALIDATION") {
    return {
      message:
        failure.code === "NOT_FOUND" ? "Template not found." : failure.message,
      ok: false,
      status: 404,
    } satisfies TemplateDownloadResult;
  }

  if (failure.code === "CONFLICT") {
    return {
      message: failure.message,
      ok: false,
      status: 409,
    } satisfies TemplateDownloadResult;
  }

  return {
    message: "Could not prepare the document download.",
    ok: false,
    status: 503,
  } satisfies TemplateDownloadResult;
};
