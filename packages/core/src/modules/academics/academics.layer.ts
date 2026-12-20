import { Layer } from "effect";

import { AcademicsRepository } from "./application/ports/academics-repository";
import { createPrismaAcademicsRepository } from "./persistence/prisma-academics-repository";

export const AcademicsLayer = Layer.succeed(
  AcademicsRepository,
  AcademicsRepository.of(createPrismaAcademicsRepository())
);
