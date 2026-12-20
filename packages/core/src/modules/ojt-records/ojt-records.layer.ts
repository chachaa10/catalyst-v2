import { Layer } from "effect";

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

const JournalRepositoryLive = Layer.succeed(
  JournalRepository,
  JournalRepository.of(createPrismaJournalRepository())
);

const TimeRecordRepositoryLive = Layer.succeed(
  TimeRecordRepository,
  TimeRecordRepository.of(createPrismaTimeRecordRepository())
);

const WarRepositoryLive = Layer.succeed(
  WarRepository,
  WarRepository.of(createPrismaWarRepository())
);

const OjtRecordsRepositoryLive = Layer.succeed(
  OjtRecordsRepository,
  OjtRecordsRepository.of(createPrismaOjtRecordsRepository())
);

const RecordsWorkflowRepositoryLive = Layer.succeed(
  RecordsWorkflowRepository,
  RecordsWorkflowRepository.of(createPrismaRecordsWorkflowRepository())
);

export const OjtRecordsLayer = Layer.mergeAll(
  JournalRepositoryLive,
  TimeRecordRepositoryLive,
  WarRepositoryLive,
  OjtRecordsRepositoryLive,
  RecordsWorkflowRepositoryLive
);
