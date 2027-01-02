import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { Effect, Result } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { createLocalFileStore } from "./local-file-storage";
import { createR2FileStorage } from "./r2-file-storage";

const storageWith = (baseDir: string) =>
  createR2FileStorage({
    downloadLink: (input) => Effect.succeed(`/files/${input.key}`),
    store: createLocalFileStore(baseDir),
  });

describe("local file storage", () => {
  it("stores, reads and deletes files on disk", async () => {
    const baseDir = await mkdtemp(path.join(tmpdir(), "catalyst-local-store-"));
    const storage = storageWith(baseDir);

    await Effect.runPromise(
      storage.storage.upload({
        bytes: new Uint8Array([9, 8, 7]),
        contentType: "application/pdf",
        key: "files/2027/01/local.pdf",
      })
    );

    const stored = await Effect.runPromise(
      storage.readStoredFile("files/2027/01/local.pdf")
    );

    expect(stored?.size).toBe(3);
    expect(stored?.httpEtag.length).toBeGreaterThan(0);
    expect(
      new Uint8Array(await new Response(stored?.body).arrayBuffer())
    ).toStrictEqual(new Uint8Array([9, 8, 7]));

    await Effect.runPromise(storage.storage.delete("files/2027/01/local.pdf"));

    const missing = await Effect.runPromise(
      Effect.result(storage.readStoredFile("files/2027/01/local.pdf"))
    );

    expect(Result.isSuccess(missing) ? missing.success : null).toBeNull();
    await rm(baseDir, { force: true, recursive: true });
  });

  it("rejects keys that escape the storage root", async () => {
    const baseDir = await mkdtemp(path.join(tmpdir(), "catalyst-local-store-"));
    const storage = storageWith(baseDir);

    const escaped = await Effect.runPromise(
      Effect.result(
        storage.storage.upload({
          bytes: new Uint8Array([1]),
          contentType: "application/pdf",
          key: "../outside.pdf",
        })
      )
    );

    const absolute = await Effect.runPromise(
      Effect.result(
        storage.storage.upload({
          bytes: new Uint8Array([1]),
          contentType: "application/pdf",
          key: path.join(baseDir, "..", "outside.pdf"),
        })
      )
    );

    expect(Result.isFailure(escaped)).toBeTruthy();
    expect(Result.isFailure(absolute)).toBeTruthy();
    await rm(baseDir, { force: true, recursive: true });
  });
});
