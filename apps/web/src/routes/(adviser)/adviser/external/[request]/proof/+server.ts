import { createExternalRegistrationService } from "@catalyst-v2/core/placements";
import { error } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { readStoredFile } from "#lib/server/file-storage.server.ts";

import type { RequestHandler } from "./$types";

export const GET = (async ({ locals, params }) => {
  const { actor } = await loadRoleHome(locals.session, "adviser");

  const proof = await runServerEffect(
    createExternalRegistrationService().reviewProof(actor, params.request)
  );

  if (!proof.ok) {
    error(404, "File not found.");
  }

  const file = await runServerEffect(readStoredFile(proof.value.storageKey));

  if (!file.ok || file.value === null) {
    error(404, "File not found.");
  }

  return new Response(file.value.body, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(
        proof.value.fileName
      )}`,
      "Content-Type": "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    },
  });
}) satisfies RequestHandler;
