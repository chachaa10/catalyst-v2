import { spawnSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const warnLimitKib = 50 * 1024;
const failLimitKib = 60 * 1024;
const workerLimitKib = 64 * 1024;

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

const parseTotalUploadKib = (output: string) => {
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

const formatMib = (kib: number) => `${(kib / 1024).toFixed(2)} MiB`;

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
  process.exit(result.status ?? 1);
}

const totalKib = parseTotalUploadKib(`${stdout}\n${stderr}`);

if (!Number.isFinite(totalKib)) {
  process.stdout.write(stdout);
  process.stderr.write(stderr);
  console.error(
    "Could not read Total Upload from the Wrangler deploy dry run."
  );
  process.exit(1);
}

console.log(
  `Worker upload size: ${formatMib(totalKib)} (${totalKib.toFixed(2)} KiB). Cloudflare limit: ${formatMib(workerLimitKib)}.`
);

if (totalKib > failLimitKib) {
  console.error(
    `Worker size exceeds the ${formatMib(failLimitKib)} failure threshold.`
  );
  process.exit(1);
}

if (totalKib > warnLimitKib) {
  console.warn(
    `Warning: Worker size exceeds the ${formatMib(warnLimitKib)} warning threshold.`
  );
} else {
  console.log(
    `Worker size is below the ${formatMib(warnLimitKib)} warning threshold.`
  );
}
