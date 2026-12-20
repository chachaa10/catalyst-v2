import { TransactionService } from "@core/shared/transaction";
import { Effect, Layer, Option } from "effect";

import { AnnouncementFeedRepository } from "./application/ports/announcement-feed-repository.js";
import { AnnouncementRepository } from "./application/ports/announcement-repository.js";
import { OjtTemplateRepository } from "./application/ports/ojt-template-repository.js";
import type { AdviserQueueRead } from "./application/ports/placement-reads-repository.js";
import { PlacementReadsRepository } from "./application/ports/placement-reads-repository.js";
import { PlacementWorkflowRepository } from "./application/ports/placement-workflow-repository.js";
import { PlacementsRepository } from "./application/ports/placements-repository.js";
import { RecordsPlacementRepository } from "./application/ports/records-placement-repository.js";
import type {
  AdviserPlacementRow,
  NarrativeHistoryRow,
  NarrativeStatusView,
  PlacementRoute,
  StudentPlacementView,
  WarStatusView,
  WarWeekView,
} from "./domain/placement-views.js";
import { createPrismaAnnouncementFeedRepository } from "./persistence/prisma-announcement-feed-repository.js";
import { createPrismaAnnouncementRepository } from "./persistence/prisma-announcement-repository.js";
import { createPrismaOjtTemplateRepository } from "./persistence/prisma-ojt-template-repository.js";
import { createPrismaPlacementReadsRepository } from "./persistence/prisma-placement-reads-repository.js";
import { createPrismaPlacementWorkflowRepository } from "./persistence/prisma-placement-workflow-repository.js";
import { createPrismaPlacementsRepository } from "./persistence/prisma-placements-repository.js";
import { createPrismaRecordsPlacementRepository } from "./persistence/prisma-records-placement-repository.js";

type PlacementReadsRepositoryContract = Parameters<
  typeof PlacementReadsRepository.of
>[0];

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

const withNarrativeStatus = <T extends { status: string }>(row: T) => ({
  ...row,
  status: narrativeStatusViewOf(row.status),
});

const withWarStatus = <T extends { status: string }>(row: T) => ({
  ...row,
  status: warStatusViewOf(row.status),
});

const inActiveTransaction = <A, E>(
  effect: Effect.Effect<A, E, TransactionService>
) =>
  Effect.gen(function* runActiveTransaction() {
    const transaction = yield* Effect.serviceOption(TransactionService);

    if (Option.isNone(transaction)) {
      return yield* Effect.die("TransactionService unavailable");
    }

    return yield* Effect.provideService(
      effect,
      TransactionService,
      transaction.value
    );
  });

const PlacementsRepositoryLive = Layer.succeed(
  PlacementsRepository,
  PlacementsRepository.of(
    (() => {
      const source = createPrismaPlacementsRepository();

      const repository: Parameters<typeof PlacementsRepository.of>[0] = {
        endPlacement: (input) =>
          inActiveTransaction(source.endPlacement(input)),
        getPlacement: (id, viewer) =>
          inActiveTransaction(source.getPlacement(id, viewer)),
        listAdvisers: () => inActiveTransaction(source.listAdvisers()),
        listPlacements: (query) =>
          inActiveTransaction(source.listPlacements(query)),
      };

      return repository;
    })()
  )
);

const PlacementWorkflowRepositoryLive = Layer.succeed(
  PlacementWorkflowRepository,
  PlacementWorkflowRepository.of(
    (() => {
      const source = createPrismaPlacementWorkflowRepository();

      const repository: Parameters<typeof PlacementWorkflowRepository.of>[0] = {
        decideClearance: (input) =>
          inActiveTransaction(source.decideClearance(input)),
        listClearances: (input) =>
          inActiveTransaction(source.listClearances(input)),
        reassignAdviser: (input) =>
          inActiveTransaction(source.reassignAdviser(input)),
        requestClearance: (input) =>
          inActiveTransaction(source.requestClearance(input)),
      };

      return repository;
    })()
  )
);

const PlacementReadsRepositoryLive = Layer.succeed(
  PlacementReadsRepository,
  PlacementReadsRepository.of(
    (() => {
      const source = createPrismaPlacementReadsRepository();

      const repository: PlacementReadsRepositoryContract = {
        listAdviserPlacements: (input) =>
          inActiveTransaction(
            source.listAdviserPlacements(input).pipe(
              Effect.map((rows) =>
                rows.map(
                  (row) =>
                    ({
                      ...row,
                      narrativeStatus: narrativeStatusViewOf(
                        row.narrativeStatus
                      ),
                    }) satisfies AdviserPlacementRow
                )
              )
            )
          ),
        listAdviserQueue: (input) =>
          inActiveTransaction(
            source.listAdviserQueue(input).pipe(
              Effect.map(
                (queue) =>
                  ({
                    narratives: queue.narratives.map(withNarrativeStatus),
                    war: queue.war.map(withWarStatus),
                  }) satisfies AdviserQueueRead
              )
            )
          ),
        listAdviserSectionContexts: (input) =>
          inActiveTransaction(source.listAdviserSectionContexts(input)),
        listNarrativeHistory: (input) =>
          inActiveTransaction(
            source
              .listNarrativeHistory(input)
              .pipe(
                Effect.map(
                  (rows) =>
                    rows.map(
                      withNarrativeStatus
                    ) satisfies NarrativeHistoryRow[]
                )
              )
          ),
        listStudentSectionContexts: (input) =>
          inActiveTransaction(source.listStudentSectionContexts(input)),
        listWarSubmissions: (input) =>
          inActiveTransaction(source.listWarSubmissions(input)),
        listWarWeeks: (input) =>
          inActiveTransaction(
            source
              .listWarWeeks(input)
              .pipe(
                Effect.map(
                  (weeks) => weeks.map(withWarStatus) satisfies WarWeekView[]
                )
              )
          ),
        readStudentPlacement: (input) =>
          inActiveTransaction(
            source.readStudentPlacement(input).pipe(
              Effect.map((row) =>
                row === null
                  ? null
                  : ({
                      ...row,
                      narrativeStatus: narrativeStatusViewOf(
                        row.narrativeStatus
                      ),
                      route: placementRouteOf(row.route),
                    } satisfies StudentPlacementView)
              )
            )
          ),
        readWarWeek: (input) =>
          inActiveTransaction(
            source
              .readWarWeek(input)
              .pipe(
                Effect.map((week) =>
                  week === null
                    ? null
                    : (withWarStatus(week) satisfies WarWeekView)
                )
              )
          ),
      };

      return repository;
    })()
  )
);

const OjtTemplateRepositoryLive = Layer.succeed(
  OjtTemplateRepository,
  OjtTemplateRepository.of(
    (() => {
      const source = createPrismaOjtTemplateRepository();

      const repository: Parameters<typeof OjtTemplateRepository.of>[0] = {
        findCurrentTemplate: (input) =>
          inActiveTransaction(source.findCurrentTemplate(input)),
        listCurrentTemplates: (input) =>
          inActiveTransaction(source.listCurrentTemplates(input)),
        publishTemplate: (input) =>
          inActiveTransaction(source.publishTemplate(input)),
        scopedSectionCourseIds: (input) =>
          inActiveTransaction(source.scopedSectionCourseIds(input)),
      };

      return repository;
    })()
  )
);

const AnnouncementRepositoryLive = Layer.succeed(
  AnnouncementRepository,
  AnnouncementRepository.of(
    (() => {
      const source = createPrismaAnnouncementRepository();

      const repository: Parameters<typeof AnnouncementRepository.of>[0] = {
        adviserSectionCourseIds: (input) =>
          inActiveTransaction(source.adviserSectionCourseIds(input)),
        listAdviserAnnouncements: (input) =>
          inActiveTransaction(source.listAdviserAnnouncements(input)),
        listSectionAnnouncements: (input) =>
          inActiveTransaction(source.listSectionAnnouncements(input)),
        postAnnouncement: (input) =>
          inActiveTransaction(source.postAnnouncement(input)),
        readAdviserAnnouncement: (input) =>
          inActiveTransaction(source.readAdviserAnnouncement(input)),
        removeAnnouncement: (input) =>
          inActiveTransaction(source.removeAnnouncement(input)),
        updateAnnouncement: (input) =>
          inActiveTransaction(source.updateAnnouncement(input)),
      };

      return repository;
    })()
  )
);

const AnnouncementFeedRepositoryLive = Layer.succeed(
  AnnouncementFeedRepository,
  AnnouncementFeedRepository.of(
    (() => {
      const source = createPrismaAnnouncementFeedRepository();

      const repository: Parameters<typeof AnnouncementFeedRepository.of>[0] = {
        acknowledgeStudentAnnouncement: (input) =>
          inActiveTransaction(source.acknowledgeStudentAnnouncement(input)),
        listStudentAnnouncementFeed: (input) =>
          inActiveTransaction(source.listStudentAnnouncementFeed(input)),
        markStudentAnnouncementRead: (input) =>
          inActiveTransaction(source.markStudentAnnouncementRead(input)),
        openStudentAnnouncementAttachment: (input) =>
          inActiveTransaction(source.openStudentAnnouncementAttachment(input)),
        readStudentAnnouncementDetail: (input) =>
          inActiveTransaction(source.readStudentAnnouncementDetail(input)),
      };

      return repository;
    })()
  )
);

const RecordsPlacementRepositoryLive = Layer.succeed(
  RecordsPlacementRepository,
  RecordsPlacementRepository.of(
    (() => {
      const source = createPrismaRecordsPlacementRepository();

      const repository: Parameters<typeof RecordsPlacementRepository.of>[0] = {
        readStudentPlacement: (input) =>
          inActiveTransaction(source.readStudentPlacement(input)),
        readStudentSchedule: (input) =>
          inActiveTransaction(source.readStudentSchedule(input)),
      };

      return repository;
    })()
  )
);

export const PlacementsLayer = Layer.mergeAll(
  PlacementsRepositoryLive,
  PlacementWorkflowRepositoryLive,
  PlacementReadsRepositoryLive,
  OjtTemplateRepositoryLive,
  AnnouncementRepositoryLive,
  AnnouncementFeedRepositoryLive,
  RecordsPlacementRepositoryLive
);
