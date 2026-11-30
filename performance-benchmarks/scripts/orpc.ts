/**
 * oRPC benchmark: procedure latency, throughput, and the shipped rate limit.
 *
 * The /rpc budget is 100 requests per minute per user, so the throughput pass
 * clears the counter rows while it runs. The last block leaves the counter
 * alone and shows the shipped ceiling.
 *
 * Run from the repo root:
 *   bun performance-benchmarks/scripts/orpc.ts
 */
import { BASE, formatStats, login, ORIGIN, sql, stats } from "./lib.ts";

const clearLimit = () => {
  sql("delete from rate_limit");
};

const call = async (path: string, body: unknown, cookie: string) => {
  const started = performance.now();
  const response = await fetch(`${BASE}${path}`, {
    body: JSON.stringify({ json: body }),
    headers: { "content-type": "application/json", cookie, ...ORIGIN },
    method: "POST",
  });
  const text = await response.text();

  return {
    elapsed: performance.now() - started,
    status: response.status,
    text,
  };
};

clearLimit();
const cookie = await login("admin");
const list = await call("/rpc/postings/list", {}, cookie);
const postingId = (JSON.parse(list.text).json as { id: string }[])[0]?.id;

const cases = [
  { body: {}, label: "healthCheck (public)", path: "/rpc/healthCheck" },
  { body: {}, label: "postings.list", path: "/rpc/postings/list" },
  { body: { postingId }, label: "postings.read", path: "/rpc/postings/read" },
  {
    body: {},
    label: "reports.ojtAggregate",
    path: "/rpc/reports/ojtAggregate",
  },
];

console.log("== sequential, warm ==");
for (const item of cases) {
  clearLimit();
  for (let index = 0; index < 8; index += 1) {
    await call(item.path, item.body, cookie);
  }

  const samples: number[] = [];
  let status = 0;
  for (let index = 0; index < 45; index += 1) {
    const result = await call(item.path, item.body, cookie);
    status = result.status;
    samples.push(result.elapsed);
  }

  console.log(`${formatStats(item.label, stats(samples))}  status=${status}`);
}

console.log("\n== throughput, 4s per level, counter cleared every 400ms ==");
for (const item of cases.slice(1)) {
  console.log(`-- ${item.label}`);
  for (const concurrency of [1, 8, 32]) {
    clearLimit();
    const timer = setInterval(clearLimit, 400);
    const deadline = performance.now() + 4000;
    const latencies: number[] = [];
    let errors = 0;

    const worker = async () => {
      while (performance.now() < deadline) {
        const result = await call(item.path, item.body, cookie);
        if (result.status === 200) {
          latencies.push(result.elapsed);
        } else {
          errors += 1;
        }
      }
    };

    await Promise.all(Array.from({ length: concurrency }, worker));
    clearInterval(timer);
    clearLimit();

    const summary = stats(latencies);
    console.log(
      `   c=${String(concurrency).padStart(2)}  rps=${(latencies.length / 4).toFixed(1).padStart(6)}  p50=${summary.p50.toFixed(0).padStart(5)}ms  p95=${summary.p95.toFixed(0).padStart(5)}ms  non-200=${errors}`
    );
  }
}

console.log("\n== shipped rate limit, no resets ==");
clearLimit();
let firstRejected = 0;
let accepted = 0;
const started = performance.now();
for (let index = 1; index <= 130; index += 1) {
  const result = await call("/rpc/healthCheck", {}, cookie);
  if (result.status === 429) {
    if (firstRejected === 0) {
      firstRejected = index;
    }
  } else {
    accepted += 1;
  }
}
console.log(
  `   ${accepted} of 130 accepted, first 429 at request ${firstRejected}, ${((performance.now() - started) / 1000).toFixed(2)}s elapsed`
);
clearLimit();
