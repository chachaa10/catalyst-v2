import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import { Schema } from "effect";

const root = path.resolve(import.meta.dirname, "..");

const generatedWorkerConfigPath = path.join(
  root,
  "apps",
  "web",
  ".svelte-kit",
  "cloudflare",
  "worker",
  "wrangler.json"
);

export const warnLimitKib = 50 * 1024;
export const failLimitKib = 60 * 1024;
export const workerLimitKib = 64 * 1024;
export const assetCountWarnLimit = 16_000;
export const assetCountFailLimit = 20_000;
export const assetFileLimitBytes = 25 * 1024 * 1024;

const oversizedListLimit = 10;

const totalUploadPattern =
  /Total Upload:\s*(?<amount>[0-9]+(?:\.[0-9]+)?)\s*(?<unit>KiB|MiB|GiB)\b/u;

const scaleForUnit = (unit: string) => {
  if (unit === "KiB") {
    return 1;
  }

  if (unit === "MiB") {
    return 1024;
  }

  if (unit === "GiB") {
    return 1024 * 1024;
  }

  return Number.NaN;
};

export const parseTotalUploadKib = (output: string) => {
  const match = totalUploadPattern.exec(output);
  const amount = match?.groups?.["amount"];
  const unit = match?.groups?.["unit"];

  if (amount === undefined || unit === undefined) {
    return Number.NaN;
  }

  const value = Number(amount);
  const scale = scaleForUnit(unit);

  return Number.isFinite(value) && Number.isFinite(scale)
    ? value * scale
    : Number.NaN;
};

export interface StaticAssetFile {
  readonly path: string;
  readonly sizeBytes: number;
}

export interface StaticAssetSummary {
  readonly count: number;
  readonly largest: StaticAssetFile | null;
  readonly oversized: readonly StaticAssetFile[];
}

export type StaticAssetCountStatus = "fail" | "ok" | "warn";

export const staticAssetCountStatus = (count: number) => {
  if (count > assetCountFailLimit) {
    return "fail" satisfies StaticAssetCountStatus;
  }

  if (count > assetCountWarnLimit) {
    return "warn" satisfies StaticAssetCountStatus;
  }

  return "ok" satisfies StaticAssetCountStatus;
};

export const summarizeStaticAssets = (files: readonly StaticAssetFile[]) => {
  let largest: StaticAssetFile | null = null;
  const oversized: StaticAssetFile[] = [];

  for (const file of files) {
    if (largest === null || file.sizeBytes > largest.sizeBytes) {
      largest = file;
    }

    if (file.sizeBytes > assetFileLimitBytes) {
      oversized.push(file);
    }
  }

  oversized.sort((left, right) => right.sizeBytes - left.sizeBytes);

  return {
    count: files.length,
    largest,
    oversized,
  } satisfies StaticAssetSummary;
};

export const listStaticAssetFiles = (directory: string) => {
  const files: StaticAssetFile[] = [];
  const pending = [directory];

  while (pending.length > 0) {
    const current = pending.pop();

    if (current === undefined) {
      continue;
    }

    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);

      if (entry.isDirectory()) {
        pending.push(fullPath);
      } else if (entry.isFile()) {
        files.push({
          path: path.relative(directory, fullPath),
          sizeBytes: statSync(fullPath).size,
        });
      }
    }
  }

  return files;
};

const workerAssetsSchema = Schema.Struct({
  binding: Schema.optional(Schema.String),
  directory: Schema.optional(Schema.String),
  run_worker_first: Schema.optional(
    Schema.Union([Schema.Boolean, Schema.String, Schema.Array(Schema.String)])
  ),
});

const generatedWorkerConfigSchema = Schema.fromJsonString(
  Schema.Struct({
    assets: Schema.optional(workerAssetsSchema),
    d1_databases: Schema.optional(Schema.Array(Schema.Unknown)),
    durable_objects: Schema.optional(
      Schema.Struct({
        bindings: Schema.optional(Schema.Array(Schema.Unknown)),
      })
    ),
    hyperdrive: Schema.optional(Schema.Array(Schema.Unknown)),
    kv_namespaces: Schema.optional(Schema.Array(Schema.Unknown)),
    migrations: Schema.optional(Schema.Array(Schema.Unknown)),
    queues: Schema.optional(
      Schema.Struct({
        consumers: Schema.optional(Schema.Array(Schema.Unknown)),
        producers: Schema.optional(Schema.Array(Schema.Unknown)),
      })
    ),
    triggers: Schema.optional(
      Schema.Struct({
        crons: Schema.optional(Schema.Array(Schema.Unknown)),
      })
    ),
  })
);

type GeneratedWorkerConfig = Schema.Schema.Type<
  typeof generatedWorkerConfigSchema
>;

type WorkerAssetsConfig = Schema.Schema.Type<typeof workerAssetsSchema>;

export interface WorkerConfigInspection {
  readonly assetsDirectory: string | null;
  readonly issues: readonly string[];
}

const hasEntries = (values: readonly unknown[] | undefined) =>
  values !== undefined && values.length > 0;

export const isRunWorkerFirstEnabled = (
  value: WorkerAssetsConfig["run_worker_first"]
) => {
  if (value === undefined || value === false) {
    return false;
  }

  return !(Array.isArray(value) && value.length === 0);
};

const unexpectedResourceIssues = (config: GeneratedWorkerConfig) => {
  const issues: string[] = [];

  if (hasEntries(config.kv_namespaces)) {
    issues.push(
      "Generated Worker config defines KV namespace bindings. Remove them before deploying on the Free plan."
    );
  }

  if (hasEntries(config.d1_databases)) {
    issues.push(
      "Generated Worker config defines D1 database bindings. Remove them before deploying on the Free plan."
    );
  }

  if (
    hasEntries(config.durable_objects?.bindings) ||
    hasEntries(config.migrations)
  ) {
    issues.push(
      "Generated Worker config defines Durable Objects. Remove them before deploying on the Free plan."
    );
  }

  if (
    hasEntries(config.queues?.producers) ||
    hasEntries(config.queues?.consumers)
  ) {
    issues.push(
      "Generated Worker config defines Queue bindings. Remove them before deploying on the Free plan."
    );
  }

  if (hasEntries(config.hyperdrive)) {
    issues.push(
      "Generated Worker config defines Hyperdrive bindings. Remove them before deploying on the Free plan."
    );
  }

  if (hasEntries(config.triggers?.crons)) {
    issues.push(
      "Generated Worker config defines cron triggers. Remove them before deploying on the Free plan."
    );
  }

  return issues;
};

export const inspectGeneratedWorkerConfig = (config: GeneratedWorkerConfig) => {
  const issues: string[] = [];
  const { assets } = config;
  let assetsDirectory: string | null = null;

  if (assets === undefined) {
    issues.push(
      "Generated Worker config has no assets section. Static assets must upload with the Worker."
    );
  } else {
    if (isRunWorkerFirstEnabled(assets.run_worker_first)) {
      issues.push(
        "Generated Worker config enables assets.run_worker_first. Static assets must run before the Worker."
      );
    }

    if (assets.binding === undefined || assets.binding.trim().length === 0) {
      issues.push(
        "Generated Worker config assets section has no binding. Add the assets binding."
      );
    }

    const { directory } = assets;

    if (directory !== undefined && directory.trim().length > 0) {
      assetsDirectory = directory;
    } else {
      issues.push(
        "Generated Worker config assets section has no directory. Build the app before this check."
      );
    }
  }

  issues.push(...unexpectedResourceIssues(config));

  return {
    assetsDirectory,
    issues,
  } satisfies WorkerConfigInspection;
};

const formatMib = (kib: number) => `${(kib / 1024).toFixed(2)} MiB`;

const formatBytesMib = (bytes: number) =>
  `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;

const reportStaticAssets = (
  directory: string,
  generatedConfigDirectory: string
) => {
  const assetsPath = path.resolve(generatedConfigDirectory, directory);

  if (!existsSync(assetsPath) || !statSync(assetsPath).isDirectory()) {
    console.error(
      `Static assets directory not found at ${path.relative(root, assetsPath)}. Build the app before this check.`
    );

    return false;
  }

  const summary = summarizeStaticAssets(listStaticAssetFiles(assetsPath));

  const largestDescription =
    summary.largest === null
      ? "none"
      : `${formatBytesMib(summary.largest.sizeBytes)} at ${summary.largest.path}`;

  console.log(
    `Static assets: ${summary.count} files (warn above ${assetCountWarnLimit}, fail above ${assetCountFailLimit}). Largest: ${largestDescription}.`
  );

  let failed = false;
  const countStatus = staticAssetCountStatus(summary.count);

  if (countStatus === "fail") {
    console.error(
      `Static asset count ${summary.count} exceeds the ${assetCountFailLimit} file Cloudflare limit.`
    );
    failed = true;
  } else if (countStatus === "warn") {
    console.warn(
      `Warning: Static asset count ${summary.count} exceeds the ${assetCountWarnLimit} file warning threshold.`
    );
  }

  if (summary.oversized.length > 0) {
    console.error(
      `Static asset files exceed the ${formatBytesMib(assetFileLimitBytes)} per-file Cloudflare limit:`
    );

    for (const file of summary.oversized.slice(0, oversizedListLimit)) {
      console.error(`  ${file.path} (${formatBytesMib(file.sizeBytes)})`);
    }

    if (summary.oversized.length > oversizedListLimit) {
      console.error(
        `  and ${summary.oversized.length - oversizedListLimit} more files.`
      );
    }

    failed = true;
  }

  return !failed;
};

const runCheck = () => {
  const result = spawnSync("bun", ["run", "--cwd", "apps/web", "deploy:dry"], {
    cwd: root,
    encoding: "utf-8",
    maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });

  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";

  if (result.status !== 0) {
    process.stdout.write(stdout);
    process.stderr.write(stderr);
    console.error("Worker size check could not complete the deploy dry run.");

    return result.status ?? 1;
  }

  const totalKib = parseTotalUploadKib(`${stdout}\n${stderr}`);

  if (!Number.isFinite(totalKib)) {
    process.stdout.write(stdout);
    process.stderr.write(stderr);
    console.error(
      "Could not read Total Upload from the Wrangler deploy dry run."
    );

    return 1;
  }

  console.log(
    `Worker upload size: ${formatMib(totalKib)} (${totalKib.toFixed(2)} KiB). Cloudflare limit: ${formatMib(workerLimitKib)}.`
  );

  let failed = false;

  if (totalKib > failLimitKib) {
    console.error(
      `Worker size exceeds the ${formatMib(failLimitKib)} failure threshold.`
    );
    failed = true;
  } else if (totalKib > warnLimitKib) {
    console.warn(
      `Warning: Worker size exceeds the ${formatMib(warnLimitKib)} warning threshold.`
    );
  } else {
    console.log(
      `Worker size is below the ${formatMib(warnLimitKib)} warning threshold.`
    );
  }

  if (!existsSync(generatedWorkerConfigPath)) {
    console.error(
      `Generated Worker config not found at ${path.relative(root, generatedWorkerConfigPath)}. Build the app before this check.`
    );

    return 1;
  }

  const config = Schema.decodeSync(generatedWorkerConfigSchema)(
    readFileSync(generatedWorkerConfigPath, "utf-8")
  );

  const inspection = inspectGeneratedWorkerConfig(config);

  for (const issue of inspection.issues) {
    console.error(issue);
    failed = true;
  }

  if (inspection.assetsDirectory !== null) {
    const staticAssetsOk = reportStaticAssets(
      inspection.assetsDirectory,
      path.dirname(generatedWorkerConfigPath)
    );

    if (!staticAssetsOk) {
      failed = true;
    }
  }

  return failed ? 1 : 0;
};

if (import.meta.main) {
  process.exit(runCheck());
}
