import { createPrismaClient } from "@catalyst-v2/db";
import { Config, Effect } from "effect";

import { createAppLayer } from "../src/layers";
import { runOfferDeadlineJobs } from "../src/modules/applications/applications.public";
import { deactivateExpiredGraduates } from "../src/modules/identity/identity.public";
import {
  runPostingDeadlineJobs,
  runScheduledPostingPublications,
} from "../src/modules/internships/internships.public";

const program = Effect.gen(function* runRecruitmentSweep() {
  const url = yield* Config.String("DATABASE_URL");

  const db = yield* Effect.acquireRelease(
    Effect.sync(() => createPrismaClient({ DATABASE_URL: url })),
    (client: { $disconnect: () => Promise<void> }) =>
      Effect.promise(async () => {
        await client.$disconnect();
      })
  );

  yield* Effect.gen(function* runRecruitmentJobs() {
    const graduates = yield* deactivateExpiredGraduates();
    const publications = yield* runScheduledPostingPublications({});
    const deadlines = yield* runPostingDeadlineJobs({});
    const offers = yield* runOfferDeadlineJobs({});

    return { deadlines, graduates, offers, publications };
  }).pipe(Effect.provide(createAppLayer(db)));
});

await Effect.runPromise(Effect.scoped(program));
