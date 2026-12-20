import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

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

const OjtRecordsRepositoryLive = Layer.effect(
  OjtRecordsRepository,
  Effect.gen(function* OjtRecordsRepositoryLive() {
    const { db } = yield* DatabaseService;

    return OjtRecordsRepository.of(createPrismaOjtRecordsRepository(db));
  })
);

const RecordsWorkflowRepositoryLive = Layer.effect(
  RecordsWorkflowRepository,
  Effect.gen(function* RecordsWorkflowRepositoryLive() {
    const { db } = yield* DatabaseService;

    return RecordsWorkflowRepository.of(
      createPrismaRecordsWorkflowRepository(db)
    );
  })
);

export const OjtRecordsLayer = Layer.mergeAll(
  JournalRepositoryLive,
  TimeRecordRepositoryLive,
  WarRepositoryLive,
  OjtRecordsRepositoryLive,
  RecordsWorkflowRepositoryLive
);
