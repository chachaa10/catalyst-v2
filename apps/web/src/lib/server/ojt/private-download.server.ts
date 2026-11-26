import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { error } from "@sveltejs/kit";
import { Effect } from "effect";

import { ENV } from "../../../env.server";
import { runServerEffect } from "../effect-result.server";

const bucket = "assets";
const downloadSeconds = 300;
const unsafeFileNameChar = /[!'()*]/gu;
let objectStore: S3Client | undefined;

const storageClient = (): S3Client => {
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

const contentDisposition = (fileName: string): string => {
  const encoded = encodeURIComponent(fileName).replaceAll(
    unsafeFileNameChar,
    (char) => `%${(char.codePointAt(0) ?? 0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="document"; filename*=UTF-8''${encoded}`;
};

export const privateDownload = async (document: {
  fileName: string;
  storageKey: string;
}): Promise<Response> => {
  const result = await runServerEffect(
    Effect.tryPromise({
      catch: (cause) => cause,
      try: () =>
        getSignedUrl(
          storageClient(),
          new GetObjectCommand({
            Bucket: bucket,
            Key: document.storageKey,
            ResponseCacheControl: "private, no-store",
            ResponseContentDisposition: contentDisposition(document.fileName),
            ResponseContentType: "application/octet-stream",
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
