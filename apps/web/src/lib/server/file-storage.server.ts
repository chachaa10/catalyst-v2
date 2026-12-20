import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { FileStorage, fileStorageError } from "@catalyst-v2/core/documents";
import type { FileDownloadLinkInput } from "@catalyst-v2/core/documents";
import { Effect, Layer } from "effect";
import { FilesError } from "files-sdk";

import { ENV } from "@/env.server";
import { getStorage } from "@/lib/neon.server";

const bucket = "assets";
const unsafeFileNameChar = /[!'()*]/gu;
let objectStore: S3Client | undefined;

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

const encodedFileName = (fileName: string) =>
  encodeURIComponent(fileName).replaceAll(
    unsafeFileNameChar,
    (character) =>
      `%${(character.codePointAt(0) ?? 0).toString(16).toUpperCase()}`
  );

const contentDisposition = (input: { fileName: string; inline: boolean }) => {
  const encoded = encodedFileName(input.fileName);

  return input.inline
    ? `inline; filename="document"; filename*=UTF-8''${encoded}`
    : `attachment; filename="document"; filename*=UTF-8''${encoded}`;
};

const transientOf = (cause: unknown) =>
  cause instanceof FilesError
    ? cause.code === "Provider" && !cause.permanent
    : true;

const failureOf = (cause: unknown) =>
  fileStorageError({
    cause,
    detail:
      cause instanceof Error && cause.message.length > 0
        ? cause.message
        : undefined,
    reason: "storage_failed",
    transient: transientOf(cause),
  });

const downloadLink = (input: FileDownloadLinkInput) =>
  Effect.tryPromise({
    catch: failureOf,
    try: async () =>
      await getSignedUrl(
        storageClient(),
        new GetObjectCommand({
          Bucket: bucket,
          Key: input.key,
          ResponseCacheControl: "private, no-store",
          ResponseContentDisposition: contentDisposition(input),
          ResponseContentType: input.contentType,
        }),
        { expiresIn: input.expiresInSeconds }
      ),
  });

export const FilesSdkStorage = Layer.succeed(
  FileStorage,
  FileStorage.of({
    delete: (key) =>
      Effect.tryPromise({
        catch: failureOf,
        try: async () => {
          await getStorage().delete(key);
        },
      }),
    downloadLink,
    upload: (input) =>
      Effect.tryPromise({
        catch: failureOf,
        try: async () => {
          await getStorage().upload(input.key, input.bytes, {
            contentType: input.contentType,
          });
        },
      }),
  })
);
