import { FileStorage } from "@catalyst-v2/core/documents";
import { error } from "@sveltejs/kit";
import { Effect } from "effect";

import { runServerEffect } from "@/lib/server/effect-result.server.ts";

const downloadSeconds = 300;

export const privateFileDownload = async (document: {
  fileName: string;
  storageKey: string;
}) => {
  const result = await runServerEffect(
    Effect.gen(function* preparePrivateFileDownload() {
      const storage = yield* FileStorage;

      return yield* storage.downloadLink({
        contentType: "application/octet-stream",
        expiresInSeconds: downloadSeconds,
        fileName: document.fileName,
        inline: false,
        key: document.storageKey,
      });
    })
  );

  if (!result.ok) {
    error(503, "Could not prepare the document download.");
  }

  return new Response(null, {
    headers: {
      "Cache-Control": "private, no-store",
      Location: result.value,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
    status: 303,
  });
};
