import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import type { StudentsRepositoryShape } from "../application/ports/students-repository";

export const createPrismaStudentsRepository = (
  _db: Database
): StudentsRepositoryShape => ({
  ping: () => Effect.succeed("ok"),
});
