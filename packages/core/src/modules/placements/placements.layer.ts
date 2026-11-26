import { Effect, Layer } from "effect";

import { DatabaseService } from "../../shared/database";
import { AnnouncementRepository } from "./application/ports/announcement-repository";
import { OjtTemplateRepository } from "./application/ports/ojt-template-repository";
import { PlacementReadsRepository } from "./application/ports/placement-reads-repository";
import { PlacementWorkflowRepository } from "./application/ports/placement-workflow-repository";
import { PlacementsRepository } from "./application/ports/placements-repository";
import { createPrismaAnnouncementRepository } from "./persistence/prisma-announcement-repository";
import { createPrismaOjtTemplateRepository } from "./persistence/prisma-ojt-template-repository";
import { createPrismaPlacementReadsRepository } from "./persistence/prisma-placement-reads-repository";
import { createPrismaPlacementWorkflowRepository } from "./persistence/prisma-placement-workflow-repository";
import { createPrismaPlacementsRepository } from "./persistence/prisma-placements-repository";

export const PlacementsRepositoryLive = Layer.effect(
  PlacementsRepository,
  Effect.gen(function* PlacementsRepositoryLive() {
    const { db } = yield* DatabaseService;
    return PlacementsRepository.of(createPrismaPlacementsRepository(db));
  })
);

export const PlacementWorkflowRepositoryLive = Layer.effect(
  PlacementWorkflowRepository,
  Effect.gen(function* PlacementWorkflowRepositoryLive() {
    const { db } = yield* DatabaseService;
    return PlacementWorkflowRepository.of(
      createPrismaPlacementWorkflowRepository(db)
    );
  })
);

export const PlacementReadsRepositoryLive = Layer.effect(
  PlacementReadsRepository,
  Effect.gen(function* PlacementReadsRepositoryLive() {
    const { db } = yield* DatabaseService;
    return PlacementReadsRepository.of(
      createPrismaPlacementReadsRepository(db)
    );
  })
);

export const OjtTemplateRepositoryLive = Layer.effect(
  OjtTemplateRepository,
  Effect.gen(function* OjtTemplateRepositoryLive() {
    const { db } = yield* DatabaseService;
    return OjtTemplateRepository.of(createPrismaOjtTemplateRepository(db));
  })
);

export const AnnouncementRepositoryLive = Layer.effect(
  AnnouncementRepository,
  Effect.gen(function* AnnouncementRepositoryLive() {
    const { db } = yield* DatabaseService;
    return AnnouncementRepository.of(createPrismaAnnouncementRepository(db));
  })
);

export const PlacementsLayer = Layer.mergeAll(
  PlacementsRepositoryLive,
  PlacementWorkflowRepositoryLive,
  PlacementReadsRepositoryLive,
  OjtTemplateRepositoryLive,
  AnnouncementRepositoryLive
);
