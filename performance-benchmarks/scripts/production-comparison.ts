import { strict as assert } from "node:assert";

import { adminCredentials } from "../../apps/web/test/e2e/env";

declare const Bun: {
  argv: readonly string[];
  spawnSync: (args: readonly string[]) => {
    exitCode: number;
    stdout: { toString: () => string };
    stderr: { toString: () => string };
  };
  sleep: (ms: number) => Promise<void>;
};

interface RewriterElement {
  getAttribute: (name: string) => string | null;
  hasAttribute: (name: string) => boolean;
}

interface Rewriter {
  on: (
    selector: string,
    handlers: { element: (element: RewriterElement) => void }
  ) => Rewriter;
  transform: (response: Response) => { text: () => Promise<string> };
}

declare const HTMLRewriter: new () => Rewriter;

const variant = Bun.argv[2];

assert.ok(variant === "before" || variant === "after");

assert.equal(
  process.env.BENCH_WRITES,
  "1",
  "Confirm disposable writes with BENCH_WRITES=1."
);

const base = `http://localhost:${variant === "before" ? 4180 : 4181}`;
const db = "catalyst_e2e_spec49_bench";
const target = "student:invitation:read";
const group = "resource:invitation";

const login = async (role: string) => {
  const response = await fetch(`${base}/api/login`, {
    body: JSON.stringify({
      identifier: `e2e.${role}@lcc.edu.ph`,
      password: adminCredentials.password,
    }),
    headers: { "content-type": "application/json", origin: base },
    method: "POST",
  });

  assert.equal(response.status, 200, `login for ${role}`);

  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
};

const sql = (query: string) => {
  const result = Bun.spawnSync([
    "docker",
    "exec",
    "catalyst-v2-postgres",
    "psql",
    "-U",
    "postgres",
    "-d",
    db,
    "-tAc",
    query,
  ]);

  assert.equal(result.exitCode, 0, result.stderr.toString());

  return Number(result.stdout.toString().trim());
};

const transactions = () =>
  sql(
    `select xact_commit + xact_rollback from pg_stat_database where datname = '${db}'`
  );

const get = async (path: string, cookie: string) => {
  const start = performance.now();

  const response = await fetch(`${base}${path}`, {
    headers: { cookie },
    redirect: "manual",
  });

  const body = await response.text();
  assert.equal(response.status, 200, path);

  return {
    body,
    bytes: Buffer.byteLength(body),
    ms: performance.now() - start,
  };
};

const stats = (samples: number[]) => {
  const sorted = samples.toSorted((a, b) => a - b);

  const select = (p: number) =>
    Number(sorted[Math.ceil(p * sorted.length) - 1].toFixed(1));

  return [select(0.5), select(0.95)];
};

const [admin, adviser, student] = await Promise.all(
  ["admin", "adviser", "student"].map(login)
);

for (const [path, cookie] of [
  ["/admin/permissions", admin],
  ["/admin", admin],
  ["/adviser/reviews", adviser],
  ["/student", student],
  ["/admin/terms", admin],
] as const) {
  for (let n = 0; n < 3; n += 1) {
    await get(path, cookie);
  }

  await Bun.sleep(1500);
  const start = transactions();
  const samples = [];

  for (let n = 0; n < 20; n += 1) {
    samples.push(await get(path, cookie));
  }

  await Bun.sleep(1500);
  console.log(
    JSON.stringify({
      variant,
      path,
      ms: stats(samples.map((sample) => sample.ms)),
      bytes: stats(samples.map((sample) => sample.bytes))[0],
      xacts: Number(((transactions() - start) / samples.length).toFixed(1)),
    })
  );
}

const path = "/admin/permissions";
const groupPath = `${path}?view=${encodeURIComponent(group)}`;
const matrix = await get(variant === "before" ? path : groupPath, admin);
const allowed: string[] = [];
let assignment = "";

const rewriter = new HTMLRewriter()
  .on("input[name=cells]", {
    element(input) {
      if (
        input.getAttribute("type") === "hidden" ||
        input.hasAttribute("checked")
      ) {
        const value = input.getAttribute("value");

        if (value !== null && value !== "") {
          allowed.push(value);
        }
      }
    },
  })
  .on("input[name=assignment]", {
    element(input) {
      assignment = input.getAttribute("value") ?? "";
    },
  });

await rewriter.transform(new Response(matrix.body)).text();

assert.ok(allowed.length > 0);

assert.ok(!allowed.includes(target));

assert.ok(variant === "before" || assignment);

const submit = async (add: boolean) => {
  const body = new URLSearchParams();

  if (variant === "after") {
    body.set("assignment", assignment);
    body.set("group", group);
  }

  for (const key of allowed) {
    body.append("cells", key);
  }

  if (add) {
    body.append("cells", target);
  }

  const start = performance.now();

  const response = await fetch(
    `${base}${variant === "before" ? path : `${groupPath}&/save`}`,
    {
      body,
      headers: {
        accept: "application/json",
        cookie: admin,
        origin: base,
        "x-sveltekit-action": "true",
      },
      method: "POST",
      redirect: "manual",
    }
  );

  const answer = await response.json();
  const elapsed = performance.now() - start;
  assert.equal(response.status, 200, JSON.stringify(answer).slice(0, 700));
  assert.equal(answer.type, "success", JSON.stringify(answer).slice(0, 700));

  return elapsed;
};

const refreshPath =
  variant === "before"
    ? path
    : `${path}/group?${new URLSearchParams({
        assignment,
        view: group,
      }).toString()}`;

const saveSamples: number[] = [];
const refreshSamples: number[] = [];
const noOpSamples: number[] = [];
const competingSamples: number[] = [];

const auditCount = () =>
  sql("select count(*) from audit_event where action = 'permission.update'");

let noOpAudits = 0;
let competingAudits = 0;

try {
  for (let n = 0; n < 16; n += 1) {
    const write = await submit(n % 2 === 0);
    const refresh = await get(refreshPath, admin);

    if (n >= 4) {
      saveSamples.push(write);
      refreshSamples.push(refresh.ms);
    }
  }

  const beforeNoOps = auditCount();

  for (let n = 0; n < 12; n += 1) {
    noOpSamples.push(await submit(false));
  }

  noOpAudits = auditCount() - beforeNoOps;
  const beforeCompeting = auditCount();

  for (let n = 0; n < 12; n += 1) {
    const add = n % 2 === 0;
    const start = performance.now();
    await Promise.all([submit(add), submit(add)]);
    competingSamples.push(performance.now() - start);
  }

  competingAudits = auditCount() - beforeCompeting;
} finally {
  await submit(false);
}

if (variant === "after") {
  assert.equal(noOpAudits, 0, "An unchanged save must not leave an audit row.");
  assert.equal(
    competingAudits,
    12,
    "Competing saves must apply each change once."
  );
}

console.log(
  JSON.stringify({
    variant,
    actionMs: stats(saveSamples),
    refreshMs: stats(refreshSamples),
    noOpActionMs: stats(noOpSamples),
    noOpAudits,
    competingPairMs: stats(competingSamples),
    competingAudits,
  })
);
