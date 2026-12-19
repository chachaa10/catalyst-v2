import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { error } from "@sveltejs/kit";
import { Data, Effect } from "effect";

import { ENV } from "@/env.server";
import { runServerEffect } from "@/lib/server/effect-result.server";

const bucket = "assets";
const downloadSeconds = 300;
const unsafeFileNameChar = /[!'()*]/gu;
let objectStore: S3Client | undefined;

class DownloadPreparationError extends Data.TaggedError(
  "DownloadPreparationError"
)<{ readonly cause: unknown }> {}

const storageClient = () => {
  objectStore ??= new S3Client({
    credentials: {
      accessKeyId: ENV.AWS_ACCESS_KEY_ID,
      secretAccessKey: ENV.AWS_SECRET_ACCESS_KEY,
    },
    endpoint: ENV.AWS_ENDPOINT_URL_S3,
    forcePathStyle: true,
    region: ENV.AWS_REGION,
  });

  return objectStore;
};

const contentDisposition = (fileName: string) => {
  const encoded = encodeURIComponent(fileName).replaceAll(
    unsafeFileNameChar,
    (char) => `%${(char.codePointAt(0) ?? 0).toString(16).toUpperCase()}`
  );

  return `attachment; filename="document"; filename*=UTF-8''${encoded}`;
};

export const privateDownload = async (document: {
  contentType?: string;
  fileName: string;
  inline?: boolean;
  storageKey: string;
}) => {
  const result = await runServerEffect(
    Effect.tryPromise({
      catch: (cause) => new DownloadPreparationError({ cause }),
      try: async () =>
        await getSignedUrl(
          storageClient(),
          new GetObjectCommand({
            Bucket: bucket,
            Key: document.storageKey,
            ResponseCacheControl: "private, no-store",
            ResponseContentDisposition: document.inline
              ? "inline"
              : contentDisposition(document.fileName),
            ResponseContentType:
              document.contentType ?? "application/octet-stream",
          }),
          { expiresIn: downloadSeconds }
        ),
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
