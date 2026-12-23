import { signFileDownloadGrant } from "#lib/server/file-download-token.server.ts";
import { ENV } from "@/env.server";

const downloadSeconds = 300;

export const privateFileLink = (document: {
  contentType: string;
  fileName: string;
  inline: boolean;
  role: string;
  storageKey: string;
  userId: string;
}) =>
  new Response(null, {
    headers: {
      "Cache-Control": "private, no-store",
      Location: `/files/${signFileDownloadGrant(
        {
          contentType: document.contentType,
          expiresInSeconds: downloadSeconds,
          fileName: document.fileName,
          inline: document.inline,
          key: document.storageKey,
          role: document.role,
          userId: document.userId,
        },
        ENV.BETTER_AUTH_SECRET
      )}`,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
    status: 303,
  });

export const privateDownload = async (document: {
  contentType?: string;
  fileName: string;
  inline?: boolean;
  role: string;
  storageKey: string;
  userId: string;
}) =>
  privateFileLink({
    contentType: document.contentType ?? "application/octet-stream",
    fileName: document.fileName,
    inline: document.inline ?? false,
    role: document.role,
    storageKey: document.storageKey,
    userId: document.userId,
  });
