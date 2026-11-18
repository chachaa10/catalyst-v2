import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import type { ReportingRepositoryShape } from "../application/ports/reporting-repository";

export const createPrismaReportingRepository = (
  _db: Database
): ReportingRepositoryShape => ({
  ping: () => Effect.succeed("ok"),
});
