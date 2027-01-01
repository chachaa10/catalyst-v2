import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { FileStorage } from "@catalyst-v2/core/documents";
import type { FileDownloadLinkInput } from "@catalyst-v2/core/documents";
import type { Layer } from "effect";
import { Effect, Result } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { createR2FileStorage, createR2ObjectStore } from "./r2-file-storage";
import type {
  ObjectStore,
  PutObjectInput,
  S3Command,
  S3SendClient,
  StoredFileObject,
} from "./r2-file-storage";

interface FakeSend {
  readonly command: string;
  readonly input: S3Command["input"];
}

interface FakeS3Responses {
  readonly delete?: () => Promise<{ ETag?: string }>;
  readonly get?: () => Promise<{
    Body?: { transformToWebStream: () => ReadableStream<Uint8Array> };
    ContentLength?: number;
    ETag?: string;
  }>;
  readonly put?: () => Promise<{ ETag?: string }>;
}

const fakeS3Client = (responses: FakeS3Responses = {}) => {
  const sent: FakeSend[] = [];

  const send = async (command: S3Command) => {
    if (command instanceof PutObjectCommand) {
      sent.push({ command: "PutObjectCommand", input: command.input });

      return await (responses.put?.() ?? Promise.resolve({}));
    }

    if (command instanceof DeleteObjectCommand) {
      sent.push({ command: "DeleteObjectCommand", input: command.input });

      return await (responses.delete?.() ?? Promise.resolve({}));
    }

    sent.push({ command: "GetObjectCommand", input: command.input });

    return await (responses.get?.() ?? Promise.resolve({}));
  };

  const client: S3SendClient = { send: async (command) => await send(command) };

  return { client, sent };
};

interface StoreCalls {
  readonly deleted: string[];
  readonly put: PutObjectInput[];
}

const fakeStore = (stored: StoredFileObject | null = null) => {
  const calls: StoreCalls = {
    deleted: [],
    put: [],
  };

  const store = {
    deleteObject: (key: string) =>
      Effect.sync(() => {
        calls.deleted.push(key);
      }),
    getObject: () => Effect.succeed(stored),
    putObject: (input: PutObjectInput) =>
      Effect.sync(() => {
        calls.put.push(input);
      }),
  } satisfies ObjectStore;

  return { calls, store };
};

const signDownload = (input: FileDownloadLinkInput) =>
  Effect.succeed(`/files/signed-${input.key}`);

const storageOf = (store: ObjectStore) =>
  createR2FileStorage({ downloadLink: signDownload, store });

const runStorage = async <A, E>(
  effect: Effect.Effect<A, E, FileStorage>,
  layer: Layer.Layer<FileStorage>
) => await Effect.runPromise(effect.pipe(Effect.provide(layer)));

describe("R2 file storage", () => {
  it("uploads bytes to the object store", async () => {
    const { calls, store } = fakeStore();
    const storage = storageOf(store);

    await runStorage(
      FileStorage.use((files) =>
        files.upload({
          bytes: new Uint8Array([1, 2, 3]),
          contentType: "application/pdf",
          key: "files/2027/01/example.pdf",
        })
      ),
      storage.layer
    );

    expect(calls.put).toStrictEqual([
      {
        bytes: new Uint8Array([1, 2, 3]),
        contentType: "application/pdf",
        key: "files/2027/01/example.pdf",
      },
    ]);
  });

  it("deletes objects by key", async () => {
    const { calls, store } = fakeStore();
    const storage = storageOf(store);

    await runStorage(
      FileStorage.use((files) => files.delete("files/2027/01/remove.pdf")),
      storage.layer
    );

    expect(calls.deleted).toStrictEqual(["files/2027/01/remove.pdf"]);
  });

  it("signs download links through the app route", async () => {
    const { store } = fakeStore();
    const storage = storageOf(store);

    const link = await runStorage(
      FileStorage.use((files) =>
        files.downloadLink({
          contentType: "application/pdf",
          expiresInSeconds: 60,
          fileName: "document.pdf",
          inline: true,
          key: "files/2027/01/read.pdf",
        })
      ),
      storage.layer
    );

    expect(link).toBe("/files/signed-files/2027/01/read.pdf");
  });

  it("returns null when the stored object is missing", async () => {
    const { store } = fakeStore();
    const storage = storageOf(store);

    const result = await Effect.runPromise(
      Effect.result(storage.readStoredFile("files/missing.pdf"))
    );

    expect(Result.isSuccess(result) ? result.success : null).toBeNull();
  });

  it("returns the object stream, size and etag", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([4, 5]));
        controller.close();
      },
    });

    const { store } = fakeStore({
      body: stream,
      httpEtag: '"etag-1"',
      size: 2,
    });

    const storage = storageOf(store);

    const result = await Effect.runPromise(
      storage.readStoredFile("files/found.pdf")
    );

    expect(result?.size).toBe(2);
    expect(result?.httpEtag).toBe('"etag-1"');
  });

  it("sends PutObject, DeleteObject and GetObject commands to the bucket", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([7]));
        controller.close();
      },
    });

    const { client, sent } = fakeS3Client({
      get: async () => {
        await Promise.resolve();

        return {
          Body: { transformToWebStream: () => stream },
          ContentLength: 1,
          ETag: '"s3-etag"',
        };
      },
    });

    const store = createR2ObjectStore(client, "catalyst-v2-files");

    await Effect.runPromise(
      store.putObject({
        bytes: new Uint8Array([1]),
        contentType: "application/pdf",
        key: "files/put.pdf",
      })
    );
    await Effect.runPromise(store.deleteObject("files/delete.pdf"));
    const stored = await Effect.runPromise(store.getObject("files/get.pdf"));

    expect(sent.map((item) => item.command)).toStrictEqual([
      "PutObjectCommand",
      "DeleteObjectCommand",
      "GetObjectCommand",
    ]);
    expect(sent[0]?.input).toMatchObject({
      Bucket: "catalyst-v2-files",
      CacheControl: "private, no-store",
      ContentType: "application/pdf",
      Key: "files/put.pdf",
    });
    expect(sent[1]?.input).toMatchObject({
      Bucket: "catalyst-v2-files",
      Key: "files/delete.pdf",
    });
    expect(sent[2]?.input).toMatchObject({
      Bucket: "catalyst-v2-files",
      Key: "files/get.pdf",
    });
    expect(stored).toMatchObject({
      httpEtag: '"s3-etag"',
      size: 1,
    });
  });

  it("maps upload failures to transient storage errors", async () => {
    const { client } = fakeS3Client({
      put: async () => {
        await Promise.resolve();
        throw new Error("R2 offline");
      },
    });

    const store = createR2ObjectStore(client, "catalyst-v2-files");

    const result = await Effect.runPromise(
      Effect.result(
        store.putObject({
          bytes: new Uint8Array([1]),
          contentType: "application/pdf",
          key: "files/fail.pdf",
        })
      )
    );

    expect(Result.isFailure(result) ? result.failure : null).toMatchObject({
      _tag: "FileStorageError",
      detail: "R2 offline",
      reason: "storage_failed",
      transient: true,
    });
  });

  it("maps S3 missing objects to null", async () => {
    const missing = new Error("NoSuchKey");
    missing.name = "NoSuchKey";
    Object.assign(missing, { $metadata: { httpStatusCode: 404 } });

    const { client } = fakeS3Client({
      get: async () => {
        await Promise.resolve();
        throw missing;
      },
    });

    const store = createR2ObjectStore(client, "catalyst-v2-files");
    const storage = storageOf(store);

    const result = await Effect.runPromise(
      Effect.result(storage.readStoredFile("files/absent.pdf"))
    );

    expect(Result.isSuccess(result) ? result.success : null).toBeNull();
  });
});
