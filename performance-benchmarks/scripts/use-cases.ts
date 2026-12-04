import { ManagedRuntime } from "effect";

import { createAppLayer } from "../../packages/core/src/layers.ts";
import { getActor } from "../../packages/core/src/modules/identity/identity.public.ts";
import {
  getPosting,
  listPostings,
} from "../../packages/core/src/modules/internships/internships.public.ts";
import { readOjtAggregate } from "../../packages/core/src/modules/reporting/reporting.public.ts";
import type { Database } from "../../packages/db/src/index.ts";
import { createPrismaClient } from "../../packages/db/src/index.ts";
import { DATABASE, formatStats, sequential, stats, timed } from "./lib.ts";

const url = `postgresql://postgres:postgres@127.0.0.1:5432/${DATABASE}`;
const db = createPrismaClient({ DATABASE_URL: url });

let ormCalls = 0;

const tracked = db.$extends({
  query: {
    $allOperations: async ({ args, query }) => {
      ormCalls += 1;
      const result: unknown = await query(args);

      return result;
    },
  },
});

const layer = createAppLayer(tracked satisfies Database);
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
const [firstPosting] = listing;

if (firstPosting === undefined) {
  throw new Error("the posting list is empty");
}

const postingId = firstPosting.id;

console.log("== database floor, raw Prisma ==");

const prismaCases = [
  [
    "posting.findMany (50 rows)",
    async () => await db.posting.findMany({ take: 50 }),
  ],
  ["posting.findFirst", async () => await db.posting.findFirst()],
  ["select 1", async () => await db.$queryRaw`select 1`],
] as const;

for (const [label, call] of prismaCases) {
  const samples = await sequential(async () => await timed(call), {
    samples: 30,
    warmup: 5,
  });

  console.log(formatStats(label, stats(samples)));
}

console.log("\n== Effect plumbing ==");

const layerSamples = await sequential(
  async () => await timed(async () => createAppLayer(db)),
  { samples: 50, warmup: 5 }
);

console.log(formatStats("createAppLayer(db)", stats(layerSamples)));

const runtimeSamples = await sequential(
  async () =>
    await timed(async () => {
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
    async () =>
      await timed(async () => {
        const result: unknown = await runtime.runPromise(program());

        return result;
      }),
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
    async () =>
      await timed(async () => {
        const built = ManagedRuntime.make(layer);
        await built.runPromise(program());
        await built.dispose();
      }),
    { samples: 30, warmup: 5 }
  );

  console.log(formatStats(label, stats(samples)));
}

await runtime.dispose();

await db.$disconnect();
