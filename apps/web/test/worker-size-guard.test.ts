import { describe, expect, it } from "vite-plus/test";

import {
  assetCountFailLimit,
  assetCountWarnLimit,
  assetFileLimitBytes,
  inspectGeneratedWorkerConfig,
  isRunWorkerFirstEnabled,
  parseTotalUploadKib,
  staticAssetCountStatus,
  summarizeStaticAssets,
} from "../../../scripts/check-worker-size";

const validConfig = {
  assets: {
    binding: "ASSETS",
    directory: "../client",
  },
  d1_databases: [],
  durable_objects: { bindings: [] },
  hyperdrive: [],
  kv_namespaces: [],
  migrations: [],
  queues: { consumers: [], producers: [] },
  triggers: {},
};

describe("Total Upload parsing", () => {
  it("parses Wrangler Total Upload units", () => {
    expect(parseTotalUploadKib("Total Upload: 15.6 MiB")).toBeCloseTo(
      15.6 * 1024
    );
    expect(parseTotalUploadKib("Total Upload: 15974.4 KiB")).toBeCloseTo(
      15_974.4
    );
    expect(parseTotalUploadKib("Total Upload: 0.01 GiB")).toBeCloseTo(
      10.24 * 1024
    );
  });

  it("returns NaN when the total is missing or unsupported", () => {
    expect(parseTotalUploadKib("upload finished")).toBeNaN();
    expect(parseTotalUploadKib("Total Upload: 1 TB")).toBeNaN();
  });
});

describe("Static asset guards", () => {
  it("classifies asset counts against warning and failure thresholds", () => {
    expect(staticAssetCountStatus(assetCountWarnLimit)).toBe("ok");
    expect(staticAssetCountStatus(assetCountWarnLimit + 1)).toBe("warn");
    expect(staticAssetCountStatus(assetCountFailLimit)).toBe("warn");
    expect(staticAssetCountStatus(assetCountFailLimit + 1)).toBe("fail");
  });

  it("summarizes counts, largest file, and oversized files", () => {
    const summary = summarizeStaticAssets([
      { path: "small.js", sizeBytes: 100 },
      { path: "limit.bin", sizeBytes: assetFileLimitBytes },
      { path: "large.bin", sizeBytes: assetFileLimitBytes + 1 },
    ]);

    expect(summary.count).toBe(3);
    expect(summary.largest).toStrictEqual({
      path: "large.bin",
      sizeBytes: assetFileLimitBytes + 1,
    });
    expect(summary.oversized.map((file) => file.path)).toStrictEqual([
      "large.bin",
    ]);
  });

  it("accepts an empty asset list", () => {
    const summary = summarizeStaticAssets([]);

    expect(summary.count).toBe(0);
    expect(summary.largest).toBeNull();
    expect(summary.oversized).toStrictEqual([]);
  });
});

describe("Generated Worker config guard", () => {
  it("accepts a valid config with static assets and empty optional bindings", () => {
    expect(inspectGeneratedWorkerConfig(validConfig)).toStrictEqual({
      assetsDirectory: "../client",
      issues: [],
    });
  });

  it("accepts disabled or absent run_worker_first values", () => {
    expect(
      [false, [], undefined].map((value) => isRunWorkerFirstEnabled(value))
    ).toStrictEqual([false, false, false]);
  });

  it("rejects enabled run_worker_first values", () => {
    expect(
      [true, ["/admin"], "all"].map((value) => isRunWorkerFirstEnabled(value))
    ).toStrictEqual([true, true, true]);
  });

  it("rejects an enabled run_worker_first setting in the generated config", () => {
    const inspection = inspectGeneratedWorkerConfig({
      ...validConfig,
      assets: {
        binding: "ASSETS",
        directory: "../client",
        run_worker_first: true,
      },
    });

    expect(inspection.issues).toStrictEqual([
      "Generated Worker config enables assets.run_worker_first. Static assets must run before the Worker.",
    ]);
  });

  it("requires the assets binding and directory", () => {
    const inspection = inspectGeneratedWorkerConfig({
      ...validConfig,
      assets: { run_worker_first: false },
    });

    expect(inspection.assetsDirectory).toBeNull();
    expect(inspection.issues).toStrictEqual([
      "Generated Worker config assets section has no binding. Add the assets binding.",
      "Generated Worker config assets section has no directory. Build the app before this check.",
    ]);
  });

  it("rejects missing assets", () => {
    const { assets, ...configWithoutAssets } = validConfig;
    const inspection = inspectGeneratedWorkerConfig(configWithoutAssets);

    expect(assets).toStrictEqual({
      binding: "ASSETS",
      directory: "../client",
    });
    expect(inspection).toStrictEqual({
      assetsDirectory: null,
      issues: [
        "Generated Worker config has no assets section. Static assets must upload with the Worker.",
      ],
    });
  });

  it("rejects unexpected paid bindings and cron triggers", () => {
    const inspection = inspectGeneratedWorkerConfig({
      ...validConfig,
      d1_databases: [{ binding: "DB" }],
      durable_objects: { bindings: [{ name: "ROOM" }] },
      hyperdrive: [{ binding: "HYPERDRIVE" }],
      kv_namespaces: [{ binding: "KV" }],
      queues: {
        consumers: [{ queue: "jobs" }],
        producers: [{ queue: "jobs" }],
      },
      triggers: { crons: ["0 * * * *"] },
    });

    expect(inspection.issues).toStrictEqual([
      "Generated Worker config defines KV namespace bindings. Remove them before deploying on the Free plan.",
      "Generated Worker config defines D1 database bindings. Remove them before deploying on the Free plan.",
      "Generated Worker config defines Durable Objects. Remove them before deploying on the Free plan.",
      "Generated Worker config defines Queue bindings. Remove them before deploying on the Free plan.",
      "Generated Worker config defines Hyperdrive bindings. Remove them before deploying on the Free plan.",
      "Generated Worker config defines cron triggers. Remove them before deploying on the Free plan.",
    ]);
  });
});
