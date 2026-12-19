import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { AnnouncementRepository } from "./application/ports/announcement-repository.js";
import { AnnouncementFeedRepository } from "./application/ports/announcement-feed-repository.js";
import { JournalRepository } from "./application/ports/journal-repository.js";
import { OjtRecordsRepository } from "./application/ports/ojt-records-repository.js";
import { OjtTemplateRepository } from "./application/ports/ojt-template-repository.js";
import type { AdviserQueueRead } from "./application/ports/placement-reads-repository.js";
import { PlacementReadsRepository } from "./application/ports/placement-reads-repository.js";
import type { FolderDraftRoute } from "./application/ports/placement-workflow-repository.js";
import { PlacementWorkflowRepository } from "./application/ports/placement-workflow-repository.js";
import { PlacementsRepository } from "./application/ports/placements-repository.js";
import { RecordsPlacementRepository } from "./application/ports/records-placement-repository.js";
import { StudentRequirementsRepository } from "./application/ports/requirements-repository.js";
import { TimeRecordRepository } from "./application/ports/time-record-repository.js";
import { WarRepository } from "./application/ports/war-repository.js";
import type {
  AdviserPlacementRow,
  NarrativeHistoryRow,
  NarrativeStatusView,
  PlacementRoute,
  StudentPlacementView,
  WarStatusView,
  WarWeekView,
} from "./domain/placement-views.js";
import { createPrismaAnnouncementRepository } from "./persistence/prisma-announcement-repository.js";
import { createPrismaAnnouncementFeedRepository } from "./persistence/prisma-announcement-feed-repository.js";
import { createPrismaJournalRepository } from "./persistence/prisma-journal-repository.js";
import { createPrismaOjtRecordsRepository } from "./persistence/prisma-ojt-records-repository.js";
import { createPrismaOjtTemplateRepository } from "./persistence/prisma-ojt-template-repository.js";
import { createPrismaPlacementReadsRepository } from "./persistence/prisma-placement-reads-repository.js";
import { createPrismaPlacementWorkflowRepository } from "./persistence/prisma-placement-workflow-repository.js";
import { createPrismaPlacementsRepository } from "./persistence/prisma-placements-repository.js";
import { createPrismaRecordsPlacementRepository } from "./persistence/prisma-records-placement-repository.js";
import { createPrismaRequirementsRepository } from "./persistence/prisma-requirements-repository.js";
import { createPrismaTimeRecordRepository } from "./persistence/prisma-time-record-repository.js";
import { createPrismaWarRepository } from "./persistence/prisma-war-repository.js";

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

const narrativeStatusViewOf: (value: string) => NarrativeStatusView = (
  value
) => {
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

const warStatusViewOf: (value: string) => WarStatusView = (value) => {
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

const PlacementsRepositoryLive = Layer.effect(
  PlacementsRepository,
  Effect.gen(function* PlacementsRepositoryLive() {
    const { db } = yield* DatabaseService;

    return PlacementsRepository.of(createPrismaPlacementsRepository(db));
  })
);

const PlacementWorkflowRepositoryLive = Layer.effect(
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

const PlacementReadsRepositoryLive = Layer.effect(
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

const OjtTemplateRepositoryLive = Layer.effect(
  OjtTemplateRepository,
  Effect.gen(function* OjtTemplateRepositoryLive() {
    const { db } = yield* DatabaseService;

    return OjtTemplateRepository.of(createPrismaOjtTemplateRepository(db));
  })
);

const AnnouncementRepositoryLive = Layer.effect(
  AnnouncementRepository,
  Effect.gen(function* AnnouncementRepositoryLive() {
    const { db } = yield* DatabaseService;

    return AnnouncementRepository.of(createPrismaAnnouncementRepository(db));
  })
);

const AnnouncementFeedRepositoryLive = Layer.effect(
  AnnouncementFeedRepository,
  Effect.gen(function* AnnouncementFeedRepositoryLive() {
    const { db } = yield* DatabaseService;

    return AnnouncementFeedRepository.of(
      createPrismaAnnouncementFeedRepository(db)
    );
  })
);

const RecordsPlacementRepositoryLive = Layer.effect(
  RecordsPlacementRepository,
  Effect.gen(function* RecordsPlacementRepositoryLive() {
    const { db } = yield* DatabaseService;

    return RecordsPlacementRepository.of(
      createPrismaRecordsPlacementRepository(db)
    );
  })
);

const OjtRecordsRepositoryLive = Layer.effect(
  OjtRecordsRepository,
  Effect.gen(function* OjtRecordsRepositoryLive() {
    const { db } = yield* DatabaseService;

    return OjtRecordsRepository.of(createPrismaOjtRecordsRepository(db));
  })
);

const StudentRequirementsRepositoryLive = Layer.effect(
  StudentRequirementsRepository,
  Effect.gen(function* StudentRequirementsRepositoryLive() {
    const { db } = yield* DatabaseService;

    return StudentRequirementsRepository.of(
      createPrismaRequirementsRepository(db)
    );
  })
);

const JournalRepositoryLive = Layer.effect(
  JournalRepository,
  Effect.gen(function* JournalRepositoryLive() {
    const { db } = yield* DatabaseService;

    return JournalRepository.of(createPrismaJournalRepository(db));
  })
);

const TimeRecordRepositoryLive = Layer.effect(
  TimeRecordRepository,
  Effect.gen(function* TimeRecordRepositoryLive() {
    const { db } = yield* DatabaseService;

    return TimeRecordRepository.of(createPrismaTimeRecordRepository(db));
  })
);

const WarRepositoryLive = Layer.effect(
  WarRepository,
  Effect.gen(function* WarRepositoryLive() {
    const { db } = yield* DatabaseService;

    return WarRepository.of(createPrismaWarRepository(db));
  })
);

export const PlacementsLayer = Layer.mergeAll(
  PlacementsRepositoryLive,
  PlacementWorkflowRepositoryLive,
  PlacementReadsRepositoryLive,
  OjtTemplateRepositoryLive,
  AnnouncementRepositoryLive,
  AnnouncementFeedRepositoryLive,
  RecordsPlacementRepositoryLive,
  OjtRecordsRepositoryLive,
  StudentRequirementsRepositoryLive,
  JournalRepositoryLive,
  TimeRecordRepositoryLive,
  WarRepositoryLive
);
