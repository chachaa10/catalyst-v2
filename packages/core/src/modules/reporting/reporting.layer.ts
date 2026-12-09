import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { ReportingRepository } from "./application/ports/reporting-repository";
import { createPrismaReportingRepository } from "./persistence/prisma-reporting-repository";

export const ReportingLayer = Layer.effect(
  ReportingRepository,
  Effect.gen(function* buildRepository() {
    const { db } = yield* DatabaseService;

    return ReportingRepository.of(createPrismaReportingRepository(db));
  })
);
