import { Effect, Layer } from "effect";

import { DatabaseService } from "../../shared/database";
import { ReportingRepository } from "./application/ports/reporting-repository";
import { createPrismaReportingRepository } from "./persistence/prisma-reporting-repository";

export const ReportingRepositoryLive = Layer.effect(
  ReportingRepository,
  Effect.gen(function* ReportingRepositoryLive() {
    const { db } = yield* DatabaseService;
    return ReportingRepository.of(createPrismaReportingRepository(db));
  })
);

export const ReportingLayer = ReportingRepositoryLive;
