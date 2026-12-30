import type { OjtTemplateVariant } from "@catalyst-v2/core/placements";
import {
  isOjtTemplateKind,
  openOjtTemplate,
} from "@catalyst-v2/core/placements";
import { error } from "@sveltejs/kit";
import { Schema } from "effect";

import { resolveSessionActor } from "#lib/server/adviser-session.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { privateDownload } from "#lib/server/ojt/private-download.server.ts";

import type { RequestHandler } from "./$types";

const variantSchema = Schema.Literals(["general", "named"]);

export const GET: RequestHandler = async ({ locals, params, url }) => {
  const actor = await resolveSessionActor(locals);

  if (actor.role !== "adviser") {
    error(403, "Adviser access is required.");
  }

  if (!isOjtTemplateKind(params.kind)) {
    error(404, "Template not found.");
  }

  const rawVariant = (url.searchParams.get("variant") ?? "").trim();
  let variant: OjtTemplateVariant | undefined;

  if (rawVariant.length > 0) {
    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(variantSchema)(rawVariant)
    );

    if (!decoded.ok) {
      error(404, "Template not found.");
    }

    variant = decoded.value;
  }

  const input =
    variant === undefined
      ? { actor, kind: params.kind }
      : { actor, kind: params.kind, variant };

  const result = await runServerEffect(openOjtTemplate(input));

  if (!result.ok) {
    const failure = diagnose(result.error);
    error(failure.status ?? 404, failure.message);
  }

  return privateDownload({
    fileName: result.value.fileName,
    role: actor.role,
    storageKey: result.value.storageKey,
    userId: actor.userId,
  });
};
