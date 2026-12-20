import { Layer } from "effect";

import { ReportingRepository } from "./application/ports/reporting-repository";
import { createPrismaReportingRepository } from "./persistence/prisma-reporting-repository";

export const ReportingLayer = Layer.succeed(
  ReportingRepository,
  ReportingRepository.of(createPrismaReportingRepository())
);
