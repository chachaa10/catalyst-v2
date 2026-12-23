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
