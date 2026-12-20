import { TransactionService } from "@core/shared/transaction";
import { Effect, Layer, Option } from "effect";

import { JournalRepository } from "./application/ports/journal-repository";
import { OjtRecordsRepository } from "./application/ports/ojt-records-repository";
import { RecordsWorkflowRepository } from "./application/ports/records-workflow-repository";
import { TimeRecordRepository } from "./application/ports/time-record-repository";
import { WarRepository } from "./application/ports/war-repository";
import { createPrismaJournalRepository } from "./persistence/prisma-journal-repository";
import { createPrismaOjtRecordsRepository } from "./persistence/prisma-ojt-records-repository";
import { createPrismaRecordsWorkflowRepository } from "./persistence/prisma-records-workflow-repository";
import { createPrismaTimeRecordRepository } from "./persistence/prisma-time-record-repository";
import { createPrismaWarRepository } from "./persistence/prisma-war-repository";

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

const JournalRepositoryLive = Layer.succeed(
  JournalRepository,
  JournalRepository.of(
    (() => {
      const source = createPrismaJournalRepository();

      const repository: Parameters<typeof JournalRepository.of>[0] = {
        deleteEntry: (input) => inActiveTransaction(source.deleteEntry(input)),
        readWorkspace: (input) =>
          inActiveTransaction(source.readWorkspace(input)),
        saveEntry: (input) => inActiveTransaction(source.saveEntry(input)),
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
        listWeek: (input) => inActiveTransaction(source.listWeek(input)),
        readContext: (input) => inActiveTransaction(source.readContext(input)),
        saveRecord: (input) => inActiveTransaction(source.saveRecord(input)),
        submitRecord: (input) =>
          inActiveTransaction(source.submitRecord(input)),
        voidRecord: (input) => inActiveTransaction(source.voidRecord(input)),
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
        listJournalEntries: (input) =>
          inActiveTransaction(source.listJournalEntries(input)),
        listReportHistory: (input) =>
          inActiveTransaction(source.listReportHistory(input)),
        listReports: (input) => inActiveTransaction(source.listReports(input)),
        listTimeRecords: (input) =>
          inActiveTransaction(source.listTimeRecords(input)),
        readPlacementContext: (input) =>
          inActiveTransaction(source.readPlacementContext(input)),
        readReport: (input) => inActiveTransaction(source.readReport(input)),
        saveDraft: (input) => inActiveTransaction(source.saveDraft(input)),
        submitReport: (input) =>
          inActiveTransaction(source.submitReport(input)),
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
          inActiveTransaction(source.readStudentRecordsDetail(input)),
        readStudentRecordsOverview: (input) =>
          inActiveTransaction(source.readStudentRecordsOverview(input)),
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
        decideNarrative: (input) =>
          inActiveTransaction(source.decideNarrative(input)),
        decideWar: (input) => inActiveTransaction(source.decideWar(input)),
        deleteJournalEntry: (input) =>
          inActiveTransaction(source.deleteJournalEntry(input)),
        deleteWarDraft: (input) =>
          inActiveTransaction(source.deleteWarDraft(input)),
        getProgress: (input) => inActiveTransaction(source.getProgress(input)),
        listJournal: (input) => inActiveTransaction(source.listJournal(input)),
        listNarratives: (input) =>
          inActiveTransaction(source.listNarratives(input)),
        listWarQueue: (input) =>
          inActiveTransaction(source.listWarQueue(input)),
        listWarReports: (input) =>
          inActiveTransaction(source.listWarReports(input)),
        saveJournalEntry: (input) =>
          inActiveTransaction(source.saveJournalEntry(input)),
        saveWarDraft: (input) =>
          inActiveTransaction(source.saveWarDraft(input)),
        submitNarrative: (input) =>
          inActiveTransaction(source.submitNarrative(input)),
        submitSignedWar: (input) =>
          inActiveTransaction(source.submitSignedWar(input)),
      };

      return repository;
    })()
  )
);

export const OjtRecordsLayer = Layer.mergeAll(
  JournalRepositoryLive,
  TimeRecordRepositoryLive,
  WarRepositoryLive,
  OjtRecordsRepositoryLive,
  RecordsWorkflowRepositoryLive
);
