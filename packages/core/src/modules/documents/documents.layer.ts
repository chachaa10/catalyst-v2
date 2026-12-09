import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { DocumentsRepository } from "./application/ports/documents-repository";
import { createPrismaDocumentsRepository } from "./persistence/prisma-documents-repository";

export const DocumentsLayer = Layer.effect(
  DocumentsRepository,
  Effect.gen(function* buildRepository() {
    const { db } = yield* DatabaseService;

    return DocumentsRepository.of(createPrismaDocumentsRepository(db));
  })
);
