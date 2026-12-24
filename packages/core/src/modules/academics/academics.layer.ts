import { Layer } from "effect";

import { AcademicsRepository } from "./application/ports/academics-repository";
import { createPrismaAcademicsRepository } from "./persistence/prisma-academics-repository";
import { CohortSettingsRepositoryLive } from "./persistence/prisma-cohort-settings-repository";

export const AcademicsLayer = Layer.mergeAll(
  Layer.succeed(
    AcademicsRepository,
    AcademicsRepository.of(createPrismaAcademicsRepository())
  ),
  CohortSettingsRepositoryLive
);
