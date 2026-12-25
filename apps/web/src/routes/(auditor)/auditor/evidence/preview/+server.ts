import { Buffer } from "node:buffer";

import { evidencePreview } from "@catalyst-v2/core/verification";
import { error } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { RequestHandler } from "./$types";

export const GET = (async ({ locals, url }) => {
  const { actor } = await loadRoleHome(locals.session, "auditor");
  const params = url.searchParams;

  if (params.size !== 2) {
    error(404, "Preview unavailable.");
  }

  const image = await runServerEffect(
    evidencePreview(
      actor,
      params.get("reference") ?? "",
      Number(params.get("revision"))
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
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
    },
  });
}) satisfies RequestHandler;
