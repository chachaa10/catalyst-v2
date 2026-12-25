import { Buffer } from "node:buffer";

import {
  registrationPreview,
  registrationPreviewQuerySchema,
} from "@catalyst-v2/core/verification";
import { error } from "@sveltejs/kit";
import { Schema } from "effect";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { RequestHandler } from "./$types";

export const GET = (async ({ locals, url }) => {
  const { actor } = await loadRoleHome(locals.session, "auditor");
  const params = url.searchParams;

  if (params.size !== 3) {
    error(404, "Preview unavailable.");
  }

  const decoded = await runServerEffect(
    Schema.decodeUnknownEffect(registrationPreviewQuerySchema)({
      item: params.get("item") ?? "",
      reference: params.get("reference") ?? "",
      revision: params.get("revision") ?? "",
    })
  );

  if (!decoded.ok) {
    error(404, "Preview unavailable.");
  }

  const image = await runServerEffect(
    registrationPreview(
      actor,
      decoded.value.reference,
      decoded.value.revision,
      decoded.value.item
    )
  );

  if (!image.ok) {
    console.error(image.error);
    error(500, "Could not load the preview.");
  }

  if (image.value === null) {
    error(404, "Preview unavailable.");
  }

  return new Response(Buffer.from(image.value, "base64"), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}) satisfies RequestHandler;
