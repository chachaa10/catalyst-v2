import { Layer } from "effect";

import { DocumentsRepository } from "./application/ports/documents-repository";
import { createPrismaDocumentsRepository } from "./persistence/prisma-documents-repository";

export const DocumentsLayer = Layer.succeed(
  DocumentsRepository,
  DocumentsRepository.of(createPrismaDocumentsRepository())
);
