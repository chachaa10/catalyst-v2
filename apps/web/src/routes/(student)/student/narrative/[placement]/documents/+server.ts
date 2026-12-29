import {
  narrativeSelectionSchema,
  downloadNarrativeDocuments,
} from "@catalyst-v2/core/ojt-records";
import { error } from "@sveltejs/kit";
import { Schema, Result, Effect } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { readStoredFile } from "#lib/server/file-storage.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params, url }) => {
  const actor = await requireStudent(locals);

  const selection = Schema.decodeResult(narrativeSelectionSchema)(
    url.searchParams.getAll("document")
  );

  if (Result.isFailure(selection)) {
    error(400, "Choose between 1 and 100 documents.");
  }

  const result = await runServerEffect(
    downloadNarrativeDocuments({
      actor,
      placementSlug: params.placement,
      documentIds: selection.success,
      read: (key, limit) =>
        Effect.gen(function* readDocument() {
          const object = yield* readStoredFile(key);

          if (!object || object.size > limit) {
            return null;
          }

          return yield* Effect.tryPromise(
            async () =>
              new Uint8Array(await new Response(object.body).arrayBuffer())
          );
        }),
    })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if ((failure.status ?? 500) >= 500) {
      error(500, "The download failed. Please try again.");
    }

    error(
      404,
      "These documents are unavailable. Refresh the list or select a smaller group."
    );
  }

  return new Response(new Uint8Array(result.value), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": 'attachment; filename="narrative-documents.zip"',
      "Content-Type": "application/zip",
      "X-Content-Type-Options": "nosniff",
    },
  });
};
