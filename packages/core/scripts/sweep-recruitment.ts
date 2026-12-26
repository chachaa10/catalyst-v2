import { createPrismaClient } from "@catalyst-v2/db";
import { Config, Effect } from "effect";

import { createAppLayer } from "../src/layers";
import {
  runPostingDeadlineJobs,
  runScheduledPostingPublications,
} from "../src/modules/internships/internships.public";

const program = Effect.gen(function* runRecruitmentSweep() {
  const url = yield* Config.String("DATABASE_URL");

  const db = yield* Effect.acquireRelease(
    Effect.sync(() => createPrismaClient({ DATABASE_URL: url })),
    (client) =>
      Effect.promise(async () => {
        await client.$disconnect();
      })
  );

  yield* Effect.gen(function* runRecruitmentJobs() {
    const publications = yield* runScheduledPostingPublications({});
    const deadlines = yield* runPostingDeadlineJobs({});

    return { deadlines, publications };
  }).pipe(Effect.provide(createAppLayer(db)));
});

await Effect.runPromise(Effect.scoped(program));
