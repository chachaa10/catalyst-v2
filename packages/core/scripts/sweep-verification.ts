import { createPrismaClient } from "@catalyst-v2/db";
import { Config, Effect } from "effect";

import { createAppLayer } from "../src/layers";
import { sweepVerification } from "../src/modules/verification/verification.public";

const program = Effect.gen(function* runSweep() {
  const url = yield* Config.String("DATABASE_URL");

  const db = yield* Effect.acquireRelease(
    Effect.sync(() => createPrismaClient({ DATABASE_URL: url })),
    (client: { $disconnect: () => Promise<void> }) =>
      Effect.promise(async () => {
        await client.$disconnect();
      })
  );

  yield* sweepVerification().pipe(Effect.provide(createAppLayer(db)));
});

await Effect.runPromise(Effect.scoped(program));
