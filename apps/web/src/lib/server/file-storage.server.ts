import { FileStorage, fileStorageError } from "@catalyst-v2/core/documents";
import type {
  FileDownloadLinkInput,
  FileStorageContract,
  FileUploadInput,
} from "@catalyst-v2/core/documents";
import { Effect, Layer } from "effect";

import { ENV } from "@/env.server";

import { signFileDownloadGrant } from "./file-download-token.server";

const filesBucket = async () => {
  const { env } = await import("cloudflare:workers");

  return env.FILES;
};

const failureOf = (cause: unknown) =>
  fileStorageError({
    cause,
    detail:
      cause instanceof Error && cause.message.length > 0
        ? cause.message
        : undefined,
    reason: "storage_failed",
    transient: true,
  });

const deleteFile = (key: string) =>
  Effect.tryPromise({
    catch: failureOf,
    try: async () => {
      const bucket = await filesBucket();

      await bucket.delete(key);
    },
  });

const downloadLink = (input: FileDownloadLinkInput) =>
  Effect.succeed(
    `/files/${signFileDownloadGrant(
      {
        contentType: input.contentType,
        expiresInSeconds: input.expiresInSeconds,
        fileName: input.fileName,
        inline: input.inline,
        key: input.key,
      },
      ENV.BETTER_AUTH_SECRET
    )}`
  );

const upload = (input: FileUploadInput) =>
  Effect.tryPromise({
    catch: failureOf,
    try: async () => {
      const bucket = await filesBucket();

      await bucket.put(input.key, input.bytes, {
        httpMetadata: {
          cacheControl: "private, no-store",
          contentType: input.contentType,
        },
      });
    },
  });

const storage: FileStorageContract = {
  delete: deleteFile,
  downloadLink,
  upload,
};

export const CloudflareFilesStorage = Layer.succeed(
  FileStorage,
  FileStorage.of(storage)
);

export const readStoredFile = (key: string) =>
  Effect.tryPromise({
    catch: failureOf,
    try: async () => {
      const bucket = await filesBucket();

      return await bucket.get(key);
    },
  });
