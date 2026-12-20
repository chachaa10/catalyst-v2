import { fileStorageError } from "@core/modules/documents/application/errors/file-storage";
import { resilientFileStorageLayer } from "@core/modules/documents/application/file-storage-resilience";
import { DocumentsRepository } from "@core/modules/documents/application/ports/documents-repository";
import { FileStorage } from "@core/modules/documents/application/ports/file-storage";
import { DatabaseService } from "@core/shared/database";
import type { ResiliencePolicy } from "@core/shared/resilience";
import { Effect, Layer } from "effect";

import { createPrismaDocumentsRepository } from "./persistence/prisma-documents-repository";

const DocumentsRepositoryLive = Layer.effect(
  DocumentsRepository,
  Effect.gen(function* buildRepository() {
    const { db } = yield* DatabaseService;

    return DocumentsRepository.of(createPrismaDocumentsRepository(db));
  })
);

const FileStorageDisabled = Layer.succeed(
  FileStorage,
  FileStorage.of({
    delete: () =>
      Effect.fail(
        fileStorageError({
          reason: "storage_not_configured",
          transient: false,
        })
      ),
    downloadLink: () =>
      Effect.fail(
        fileStorageError({
          reason: "storage_not_configured",
          transient: false,
        })
      ),
    upload: () =>
      Effect.fail(
        fileStorageError({
          reason: "storage_not_configured",
          transient: false,
        })
      ),
  })
);

export const documentsLayer = (
  fileStorage: Layer.Layer<FileStorage> = FileStorageDisabled,
  policy?: ResiliencePolicy
) =>
  Layer.merge(
    DocumentsRepositoryLive,
    resilientFileStorageLayer(fileStorage, policy)
  );

export const DocumentsLayer = documentsLayer();
