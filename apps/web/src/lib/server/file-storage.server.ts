import { tmpdir } from "node:os";
import path from "node:path";

import { FileStorage } from "@catalyst-v2/core/documents";
import { Effect, Layer } from "effect";

import { ENV } from "@/env.server";

import { signFileDownloadGrant } from "./file-download-token.server";
import { createLocalFileStore } from "./local-file-storage";
import {
  createR2Client,
  createR2FileStorage,
  createR2ObjectStore,
} from "./r2-file-storage";

const downloadLink = (input: {
  readonly contentType: string;
  readonly expiresInSeconds: number;
  readonly fileName: string;
  readonly inline: boolean;
  readonly key: string;
}) =>
  Effect.suspend(() =>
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
    )
  );

const createStorage = () => {
  if (ENV.APP_ENV === "production") {
    const client = createR2Client({
      accessKeyId: ENV.R2_ACCESS_KEY_ID,
      accountId: ENV.R2_ACCOUNT_ID,
      secretAccessKey: ENV.R2_SECRET_ACCESS_KEY,
    });

    return createR2FileStorage({
      downloadLink,
      store: createR2ObjectStore(client, ENV.R2_BUCKET_NAME),
    });
  }

  return createR2FileStorage({
    downloadLink,
    store: createLocalFileStore(path.join(tmpdir(), "catalyst-v2-local-files")),
  });
};

let resolved: ReturnType<typeof createStorage> | undefined;

const activeStorage = () => {
  resolved ??= createStorage();

  return resolved;
};

export const FilesStorage = Layer.succeed(
  FileStorage,
  FileStorage.of({
    delete: (key) => Effect.suspend(() => activeStorage().storage.delete(key)),
    downloadLink,
    upload: (input) =>
      Effect.suspend(() => activeStorage().storage.upload(input)),
  })
);

export const readStoredFile = (key: string) =>
  Effect.suspend(() => activeStorage().readStoredFile(key));
