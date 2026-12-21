import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { fileStorageError } from "@core/modules/documents/application/errors/file-storage";
import type { FileDownloadLinkInput } from "@core/modules/documents/application/ports/file-storage";
import { FileStorage } from "@core/modules/documents/application/ports/file-storage";
import { Effect, Layer } from "effect";
import { Files, FilesError } from "files-sdk";
import { neon as neonStorageAdapter } from "files-sdk/neon";

export interface FilesSdkStorageConfig {
  readonly accessKeyId: string;
  readonly bucket: string;
  readonly endpoint: string;
  readonly region: string;
  readonly secretAccessKey: string;
}

const unsafeFileNameChar = /[!'()*]/gu;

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

export const fileStorageFailureOf = (cause: unknown) =>
  fileStorageError({
    cause,
    detail:
      cause instanceof Error && cause.message.length > 0
        ? cause.message
        : undefined,
    reason: "storage_failed",
    transient: transientOf(cause),
  });

export const createFilesSdkStorage = (config: FilesSdkStorageConfig) => {
  let objectStore: S3Client | undefined;
  let files: Files | undefined;

  const storageClient = () => {
    objectStore ??= new S3Client({
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      endpoint: config.endpoint,
      forcePathStyle: true,
      region: config.region,
    });

    return objectStore;
  };

  const filesClient = () => {
    files ??= new Files({
      adapter: neonStorageAdapter({
        accessKeyId: config.accessKeyId,
        bucket: config.bucket,
        endpoint: config.endpoint,
        region: config.region,
        secretAccessKey: config.secretAccessKey,
      }),
    });

    return files;
  };

  const downloadLink = (input: FileDownloadLinkInput) =>
    Effect.tryPromise({
      catch: fileStorageFailureOf,
      try: async () =>
        await getSignedUrl(
          storageClient(),
          new GetObjectCommand({
            Bucket: config.bucket,
            Key: input.key,
            ResponseCacheControl: "private, no-store",
            ResponseContentDisposition: contentDisposition(input),
            ResponseContentType: input.contentType,
          }),
          { expiresIn: input.expiresInSeconds }
        ),
    });

  return Layer.succeed(
    FileStorage,
    FileStorage.of({
      delete: (key) =>
        Effect.tryPromise({
          catch: fileStorageFailureOf,
          try: async () => {
            await filesClient().delete(key);
          },
        }),
      downloadLink,
      upload: (input) =>
        Effect.tryPromise({
          catch: fileStorageFailureOf,
          try: async () => {
            await filesClient().upload(input.key, input.bytes, {
              contentType: input.contentType,
            });
          },
        }),
    })
  );
};
