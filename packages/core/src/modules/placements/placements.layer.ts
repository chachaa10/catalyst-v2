import { Effect, Layer } from "effect";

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

const PlacementsRepositoryLive = Layer.succeed(
  PlacementsRepository,
  PlacementsRepository.of(
    (() => {
      const source = createPrismaPlacementsRepository();

      const repository: Parameters<typeof PlacementsRepository.of>[0] = {
        endPlacement: (input) => source.endPlacement(input),
        getPlacement: (id, viewer) => source.getPlacement(id, viewer),
        listAdvisers: () => source.listAdvisers(),
        listPlacements: (query) => source.listPlacements(query),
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
        decideClearance: (input) => source.decideClearance(input),
        listClearances: (input) => source.listClearances(input),
        reassignAdviser: (input) => source.reassignAdviser(input),
        requestClearance: (input) => source.requestClearance(input),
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
                  counts: queue.counts,
                  narratives: queue.narratives.map(withNarrativeStatus),
                  war: queue.war.map(withWarStatus),
                }) satisfies AdviserQueueRead
            )
          ),
        listAdviserSectionContexts: (input) =>
          source.listAdviserSectionContexts(input),
        listNarrativeHistory: (input) =>
          source
            .listNarrativeHistory(input)
            .pipe(
              Effect.map(
                (rows) =>
                  rows.map(withNarrativeStatus) satisfies NarrativeHistoryRow[]
              )
            ),
        listStudentSectionContexts: (input) =>
          source.listStudentSectionContexts(input),
        listWarSubmissions: (input) => source.listWarSubmissions(input),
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
                week === null
                  ? null
                  : (withWarStatus(week) satisfies WarWeekView)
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
        findCurrentTemplate: (input) => source.findCurrentTemplate(input),
        listCurrentTemplates: (input) => source.listCurrentTemplates(input),
        publishTemplate: (input) => source.publishTemplate(input),
        scopedSectionCourseIds: (input) => source.scopedSectionCourseIds(input),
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
        dueBroadcasts: source.dueBroadcasts,
        claimBroadcast: source.claimBroadcast,
        staffBroadcasts: source.staffBroadcasts,
        publishBroadcast: source.publishBroadcast,
        broadcastOptions: source.broadcastOptions,
        archiveBroadcast: source.archiveBroadcast,
        setBroadcastEmail: source.setBroadcastEmail,
        adviserSectionCourseIds: (input) =>
          source.adviserSectionCourseIds(input),
        listAdviserAnnouncements: (input) =>
          source.listAdviserAnnouncements(input),
        listSectionAnnouncements: (input) =>
          source.listSectionAnnouncements(input),
        postAnnouncement: (input) => source.postAnnouncement(input),
        readAdviserAnnouncement: (input) =>
          source.readAdviserAnnouncement(input),
        removeAnnouncement: (input) => source.removeAnnouncement(input),
        updateAnnouncement: (input) => source.updateAnnouncement(input),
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
          source.acknowledgeStudentAnnouncement(input),
        listStudentAnnouncementFeed: (input) =>
          source.listStudentAnnouncementFeed(input),
        markStudentAnnouncementRead: (input) =>
          source.markStudentAnnouncementRead(input),
        openStudentAnnouncementAttachment: (input) =>
          source.openStudentAnnouncementAttachment(input),
        readStudentAnnouncementDetail: (input) =>
          source.readStudentAnnouncementDetail(input),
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
        readStudentPlacement: (input) => source.readStudentPlacement(input),
        readStudentSchedule: (input) => source.readStudentSchedule(input),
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
