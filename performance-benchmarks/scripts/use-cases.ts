import { ManagedRuntime } from "effect";
import type { Effect } from "effect";

/**
 * In-process benchmark: separates database time, Effect plumbing, and the
 * per-request runtime from HTTP overhead.
 *
 * The oRPC adapter builds a managed runtime for each call. This script shows
 * that this cost is small next to the database work.
 *
 * The script reads the local database and writes nothing.
 *
 * Run from the repo root:
 *   bun performance-benchmarks/scripts/use-cases.ts
 */
import { createAppLayer } from "../../packages/core/src/layers.ts";
import { getActor } from "../../packages/core/src/modules/identity/identity.public.ts";
import {
  getPosting,
  listPostings,
} from "../../packages/core/src/modules/internships/internships.public.ts";
import { readOjtAggregate } from "../../packages/core/src/modules/reporting/reporting.public.ts";
import { createPrismaClient } from "../../packages/db/src/index.ts";
import { DATABASE, formatStats, sequential, stats, timed } from "./lib.ts";

const url = `postgresql://postgres:postgres@127.0.0.1:5432/${DATABASE}`;
const db = createPrismaClient({ DATABASE_URL: url });

// Count the ORM calls of one use case. An extension sees every call the
// repositories make through this client.
let ormCalls = 0;
const tracked = db.$extends({
  query: {
    $allOperations: ({ args, query }) => {
      ormCalls += 1;
      return query(args);
    },
  },
});
const layer = createAppLayer(tracked as unknown as typeof db);
const runtime = ManagedRuntime.make(layer);

const user = await db.user.findUniqueOrThrow({
  select: { id: true },
  where: { email: "catalyst.jobportal@gmail.com" },
});
const actor = await runtime.runPromise(getActor({ userId: user.id }));
if (actor === null) {
  throw new Error("the admin account has no role");
}

const listing = await runtime.runPromise(listPostings({ actor, search: "" }));
const postingId = (listing[0] as { id: string }).id;

console.log("== database floor, raw Prisma ==");
const prismaCases = [
  ["posting.findMany (50 rows)", () => db.posting.findMany({ take: 50 })],
  ["posting.findFirst", () => db.posting.findFirst()],
  ["select 1", () => db.$queryRaw`select 1`],
] as const;

for (const [label, call] of prismaCases) {
  const samples = await sequential(() => timed(call), {
    samples: 30,
    warmup: 5,
  });
  console.log(formatStats(label, stats(samples)));
}

console.log("\n== Effect plumbing ==");
const layerSamples = await sequential(
  async () => timed(async () => createAppLayer(db)),
  { samples: 50, warmup: 5 }
);
console.log(formatStats("createAppLayer(db)", stats(layerSamples)));

const runtimeSamples = await sequential(
  async () =>
    timed(async () => {
      const built = ManagedRuntime.make(layer);
      await built.dispose();
    }),
  { samples: 30, warmup: 5 }
);
console.log(
  formatStats("ManagedRuntime.make + dispose", stats(runtimeSamples))
);

console.log("\n== use cases, shared runtime ==");
const cases = [
  ["listPostings", () => listPostings({ actor, search: "" })],
  ["getPosting", () => getPosting({ actor, postingId })],
  ["readOjtAggregate", () => readOjtAggregate({ actor })],
  ["getActor", () => getActor({ userId: user.id })],
] as const;

for (const [label, program] of cases) {
  const samples = await sequential(
    () => timed(async () => runtime.runPromise(program())),
    { samples: 30, warmup: 10 }
  );
  console.log(formatStats(label, stats(samples)));
}

console.log("\n== ORM calls per use case ==");
for (const [label, program] of cases) {
  await runtime.runPromise(program());
  ormCalls = 0;
  await runtime.runPromise(program());
  console.log(`${label.padEnd(20)} ${ormCalls} calls`);
}

console.log("\n== oRPC adapter path: runtime per call ==");
for (const [label, program] of [
  ["listPostings", () => listPostings({ actor, search: "" })],
  ["readOjtAggregate", () => readOjtAggregate({ actor })],
] as const) {
  const samples = await sequential(
    () =>
      timed(async () => {
        const built = ManagedRuntime.make(layer);
        await built.runPromise(program() as unknown as Effect.Effect<unknown>);
        await built.dispose();
      }),
    { samples: 30, warmup: 5 }
  );
  console.log(formatStats(label, stats(samples)));
}

await runtime.dispose();
await db.$disconnect();
