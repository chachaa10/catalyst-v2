import { Layer } from "effect";

import { JournalRepository } from "./application/ports/journal-repository";
import { OjtRecordsRepository } from "./application/ports/ojt-records-repository";
import { RecordsWorkflowRepository } from "./application/ports/records-workflow-repository";
import { TimeRecordRepository } from "./application/ports/time-record-repository";
import { WarRepository } from "./application/ports/war-repository";
import { WorkRecordsRepository } from "./application/ports/work-records-repository";
import { createPrismaJournalRepository } from "./persistence/prisma-journal-repository";
import { createPrismaOjtRecordsRepository } from "./persistence/prisma-ojt-records-repository";
import { createPrismaRecordsWorkflowRepository } from "./persistence/prisma-records-workflow-repository";
import { createPrismaTimeRecordRepository } from "./persistence/prisma-time-record-repository";
import { createPrismaWarRepository } from "./persistence/prisma-war-repository";
import { createPrismaWorkRecordsRepository } from "./persistence/prisma-work-records-repository";

const JournalRepositoryLive = Layer.succeed(
  JournalRepository,
  JournalRepository.of(
    (() => {
      const source = createPrismaJournalRepository();

      const repository: Parameters<typeof JournalRepository.of>[0] = {
        deleteEntry: (input) => source.deleteEntry(input),
        readWorkspace: (input) => source.readWorkspace(input),
        saveEntry: (input) => source.saveEntry(input),
      };

      return repository;
    })()
  )
);

const TimeRecordRepositoryLive = Layer.succeed(
  TimeRecordRepository,
  TimeRecordRepository.of(
    (() => {
      const source = createPrismaTimeRecordRepository();

      const repository: Parameters<typeof TimeRecordRepository.of>[0] = {
        listPlacementRecords: (input) => source.listPlacementRecords(input),
        listWeek: (input) => source.listWeek(input),
        readContext: (input) => source.readContext(input),
        reviewRecord: (input) => source.reviewRecord(input),
        saveRecord: (input) => source.saveRecord(input),
        submitRecord: (input) => source.submitRecord(input),
        voidRecord: (input) => source.voidRecord(input),
      };

      return repository;
    })()
  )
);

const WarRepositoryLive = Layer.succeed(
  WarRepository,
  WarRepository.of(
    (() => {
      const source = createPrismaWarRepository();

      const repository: Parameters<typeof WarRepository.of>[0] = {
        listJournalEntries: (input) => source.listJournalEntries(input),
        listReportHistory: (input) => source.listReportHistory(input),
        listReports: (input) => source.listReports(input),
        listTimeRecords: (input) => source.listTimeRecords(input),
        readPlacementContext: (input) => source.readPlacementContext(input),
        readReport: (input) => source.readReport(input),
        saveDraft: (input) => source.saveDraft(input),
        submitReport: (input) => source.submitReport(input),
      };

      return repository;
    })()
  )
);

const OjtRecordsRepositoryLive = Layer.succeed(
  OjtRecordsRepository,
  OjtRecordsRepository.of(
    (() => {
      const source = createPrismaOjtRecordsRepository();

      const repository: Parameters<typeof OjtRecordsRepository.of>[0] = {
        readStudentRecordsDetail: (input) =>
          source.readStudentRecordsDetail(input),
        readStudentRecordsOverview: (input) =>
          source.readStudentRecordsOverview(input),
      };

      return repository;
    })()
  )
);

const RecordsWorkflowRepositoryLive = Layer.succeed(
  RecordsWorkflowRepository,
  RecordsWorkflowRepository.of(
    (() => {
      const source = createPrismaRecordsWorkflowRepository();

      const repository: Parameters<typeof RecordsWorkflowRepository.of>[0] = {
        decideNarrative: (input) => source.decideNarrative(input),
        decideWar: (input) => source.decideWar(input),
        deleteJournalEntry: (input) => source.deleteJournalEntry(input),
        deleteWarDraft: (input) => source.deleteWarDraft(input),
        getProgress: (input) => source.getProgress(input),
        listJournal: (input) => source.listJournal(input),
        listNarratives: (input) => source.listNarratives(input),
        listWarQueue: (input) => source.listWarQueue(input),
        listWarReports: (input) => source.listWarReports(input),
        warPlacementSlug: (slug) => source.warPlacementSlug(slug),
        reopenWar: (input) => source.reopenWar(input),
        saveJournalEntry: (input) => source.saveJournalEntry(input),
        saveWarDraft: (input) => source.saveWarDraft(input),
        readNarrativeReview: (input) => source.readNarrativeReview(input),
        updateNarrativeReview: (input) => source.updateNarrativeReview(input),
        readNarrativeFiles: (input) => source.readNarrativeFiles(input),
        saveNarrativeDraft: (input) => source.saveNarrativeDraft(input),
        submitNarrative: (input) => source.submitNarrative(input),
        submitSignedWar: (input) => source.submitSignedWar(input),
      };

      return repository;
    })()
  )
);

const WorkRecordsRepositoryLive = Layer.succeed(
  WorkRecordsRepository,
  WorkRecordsRepository.of(createPrismaWorkRecordsRepository())
);

export const OjtRecordsLayer = Layer.mergeAll(
  JournalRepositoryLive,
  TimeRecordRepositoryLive,
  WarRepositoryLive,
  OjtRecordsRepositoryLive,
  RecordsWorkflowRepositoryLive,
  WorkRecordsRepositoryLive
);
