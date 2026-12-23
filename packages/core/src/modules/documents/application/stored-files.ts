import { fileStorageError } from "@core/modules/documents/application/errors/file-storage";
import type { DocumentsRepositoryContract } from "@core/modules/documents/application/ports/documents-repository";
import { DocumentsRepository } from "@core/modules/documents/application/ports/documents-repository";
import type { FileUploadInput } from "@core/modules/documents/application/ports/file-storage";
import { FileStorage } from "@core/modules/documents/application/ports/file-storage";
import { DateTime, Effect } from "effect";

const storageBudgetBytes = 8 * 1024 * 1024 * 1024;
const uploadPurgeLimit = 3;

const storedBytesOrFailure = (repository: DocumentsRepositoryContract) =>
  repository.sumStoredBytes.pipe(
    Effect.mapError((cause) =>
      fileStorageError({
        cause,
        reason: "storage_failed",
        transient: true,
      })
    )
  );

export const purgeExpiredFiles = Effect.fn("documents.purgeExpiredFiles")(
  function* purgeExpiredFiles(input: { now: Date; limit: number }) {
    const repository = yield* DocumentsRepository;
    const storage = yield* FileStorage;
    const limit = Math.max(0, Math.trunc(input.limit));

    if (limit === 0) {
      return { removed: 0, skipped: 0 };
    }

    const candidates = yield* repository.listExpiredUnreferencedFiles({
      limit,
      now: input.now,
    });

    let removed = 0;
    let skipped = 0;

    for (const candidate of candidates) {
      const deletedObject = yield* Effect.isSuccess(
        storage.delete(candidate.storageKey)
      );

      if (!deletedObject) {
        skipped += 1;
        continue;
      }

      const deletedRow = yield* repository.deleteExpiredUnreferencedFile({
        id: candidate.id,
        now: input.now,
      });

      if (deletedRow) {
        removed += 1;
      } else {
        skipped += 1;
      }
    }

    return { removed, skipped };
  }
);

export const uploadStoredFile = (input: FileUploadInput) =>
  Effect.gen(function* uploadStoredFileEffect() {
    const repository = yield* DocumentsRepository;
    const storage = yield* FileStorage;
    const incomingBytes = input.bytes.byteLength;
    const usedBytes = yield* storedBytesOrFailure(repository);

    if (usedBytes + incomingBytes <= storageBudgetBytes) {
      return yield* storage.upload(input);
    }

    const now = yield* DateTime.nowAsDate;

    yield* Effect.ignore(purgeExpiredFiles({ limit: uploadPurgeLimit, now }));

    const remainingBytes = yield* storedBytesOrFailure(repository);

    if (remainingBytes + incomingBytes > storageBudgetBytes) {
      return yield* fileStorageError({
        reason: "storage_quota_exceeded",
        transient: false,
      });
    }

    return yield* storage.upload(input);
  });
