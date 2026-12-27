import { error } from "@sveltejs/kit";

import { diagnose } from "#lib/server/error-message.server.ts";
import { privateFileLink } from "#lib/server/ojt/private-download.server.ts";

export const privateFileDownload = (document: {
  fileName: string;
  role: string;
  storageKey: string;
  userId: string;
}) =>
  privateFileLink({
    contentType: "application/octet-stream",
    fileName: document.fileName,
    inline: false,
    role: document.role,
    storageKey: document.storageKey,
    userId: document.userId,
  });

export const privateDocumentError: (cause: unknown) => never = (cause) => {
  const failure = diagnose(cause);

  if (failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN") {
    error(404, "Document not found.");
  }

  error(failure.status ?? 400, failure.message);
};
