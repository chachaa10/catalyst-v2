import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { fileStorageError } from "@catalyst-v2/core/documents";
import { Effect } from "effect";

import type {
  ObjectStore,
  PutObjectInput,
  StoredFileObject,
} from "./r2-file-storage";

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

const streamOf = (bytes: Uint8Array) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });

export const createLocalFileStore = (baseDir: string) => {
  const root = path.resolve(baseDir);

  const pathOf = (key: string) => {
    const resolved = path.resolve(root, key);

    if (resolved !== root && resolved.startsWith(`${root}${path.sep}`)) {
      return resolved;
    }

    throw new Error("File key is outside the storage root.");
  };

  const store = {
    deleteObject: (key: string) =>
      Effect.tryPromise({
        catch: failureOf,
        try: async () => {
          await rm(pathOf(key), { force: true });
        },
      }),
    getObject: (key: string) =>
      Effect.tryPromise({
        catch: failureOf,
        try: async () => await readFile(pathOf(key)),
      }).pipe(
        Effect.map(
          (bytes) =>
            ({
              body: streamOf(bytes),
              httpEtag: `"${createHash("sha256").update(bytes).digest("hex")}"`,
              size: bytes.byteLength,
            }) satisfies StoredFileObject
        )
      ),
    putObject: (input: PutObjectInput) =>
      Effect.tryPromise({
        catch: failureOf,
        try: async () => {
          const filePath = pathOf(input.key);

          await mkdir(path.dirname(filePath), { recursive: true });
          await writeFile(filePath, input.bytes);
        },
      }),
  } satisfies ObjectStore;

  return store;
};
