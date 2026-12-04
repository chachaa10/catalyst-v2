import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { AnnouncementRepository } from "./application/ports/announcement-repository";
import { OjtTemplateRepository } from "./application/ports/ojt-template-repository";
import type { AdviserQueueRead } from "./application/ports/placement-reads-repository";
import { PlacementReadsRepository } from "./application/ports/placement-reads-repository";
import type { FolderDraftRoute } from "./application/ports/placement-workflow-repository";
import { PlacementWorkflowRepository } from "./application/ports/placement-workflow-repository";
import { PlacementsRepository } from "./application/ports/placements-repository";
import type {
  AdviserPlacementRow,
  NarrativeHistoryRow,
  NarrativeStatusView,
  PlacementRoute,
  StudentPlacementView,
  WarStatusView,
  WarWeekView,
} from "./domain/placement-views";
import { createPrismaAnnouncementRepository } from "./persistence/prisma-announcement-repository";
import { createPrismaOjtTemplateRepository } from "./persistence/prisma-ojt-template-repository";
import { createPrismaPlacementReadsRepository } from "./persistence/prisma-placement-reads-repository";
import { createPrismaPlacementWorkflowRepository } from "./persistence/prisma-placement-workflow-repository";
import { createPrismaPlacementsRepository } from "./persistence/prisma-placements-repository";

type PlacementWorkflowRepositoryContract = Parameters<
  typeof PlacementWorkflowRepository.of
>[0];

type PlacementReadsRepositoryContract = Parameters<
  typeof PlacementReadsRepository.of
>[0];

const folderDraftRouteOf = (value: string | null) =>
  value === "outside" || value === "portal"
    ? (value satisfies FolderDraftRoute)
    : null;

const placementRouteOf = (value: string) =>
  value === "outside"
    ? ("outside" satisfies PlacementRoute)
    : ("portal" satisfies PlacementRoute);

const narrativeStatusViewOf = (value: string) => {
  if (
    value === "none" ||
    value === "in_review" ||
    value === "returned" ||
    value === "accepted"
  ) {
    return value satisfies NarrativeStatusView;
  }

  return "none" satisfies NarrativeStatusView;
};

const warStatusViewOf = (value: string) => {
  if (
    value === "none" ||
    value === "draft" ||
    value === "in_review" ||
    value === "recorded" ||
    value === "returned"
  ) {
    return value satisfies WarStatusView;
  }

  return "none" satisfies WarStatusView;
};

const withFolderDraftRoute = <T extends { route: string | null }>(row: T) => ({
  ...row,
  route: folderDraftRouteOf(row.route),
});

const withNarrativeStatus = <T extends { status: string }>(row: T) => ({
  ...row,
  status: narrativeStatusViewOf(row.status),
});

const withWarStatus = <T extends { status: string }>(row: T) => ({
  ...row,
  status: warStatusViewOf(row.status),
});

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

    const source = createPrismaPlacementWorkflowRepository(db);

    const repository: PlacementWorkflowRepositoryContract = {
      ...source,
      readFolderDraft: (input) =>
        source
          .readFolderDraft(input)
          .pipe(
            Effect.map((row) =>
              row === null ? null : withFolderDraftRoute(row)
            )
          ),
      saveFolderDraft: (input) =>
        source.saveFolderDraft(input).pipe(Effect.map(withFolderDraftRoute)),
    };

    return PlacementWorkflowRepository.of(repository);
  })
);

export const PlacementReadsRepositoryLive = Layer.effect(
  PlacementReadsRepository,
  Effect.gen(function* PlacementReadsRepositoryLive() {
    const { db } = yield* DatabaseService;

    const source = createPrismaPlacementReadsRepository(db);

    const repository: PlacementReadsRepositoryContract = {
      ...source,
      listAdviserPlacements: (input) =>
        source.listAdviserPlacements(input).pipe(
          Effect.map((rows) =>
            rows.map(
              (row) =>
                ({
                  ...row,
                  narrativeStatus: narrativeStatusViewOf(row.narrativeStatus),
                }) satisfies AdviserPlacementRow
            )
          )
        ),
      listAdviserQueue: (input) =>
        source.listAdviserQueue(input).pipe(
          Effect.map(
            (queue) =>
              ({
                narratives: queue.narratives.map(withNarrativeStatus),
                war: queue.war.map(withWarStatus),
              }) satisfies AdviserQueueRead
          )
        ),
      listNarrativeHistory: (input) =>
        source
          .listNarrativeHistory(input)
          .pipe(
            Effect.map(
              (rows) =>
                rows.map(withNarrativeStatus) satisfies NarrativeHistoryRow[]
            )
          ),
      listWarWeeks: (input) =>
        source
          .listWarWeeks(input)
          .pipe(
            Effect.map(
              (weeks) => weeks.map(withWarStatus) satisfies WarWeekView[]
            )
          ),
      readStudentPlacement: (input) =>
        source.readStudentPlacement(input).pipe(
          Effect.map((row) =>
            row === null
              ? null
              : ({
                  ...row,
                  narrativeStatus: narrativeStatusViewOf(row.narrativeStatus),
                  route: placementRouteOf(row.route),
                } satisfies StudentPlacementView)
          )
        ),
      readWarWeek: (input) =>
        source
          .readWarWeek(input)
          .pipe(
            Effect.map((week) =>
              week === null ? null : (withWarStatus(week) satisfies WarWeekView)
            )
          ),
    };

    return PlacementReadsRepository.of(repository);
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
