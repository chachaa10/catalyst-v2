import { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { authorizeStoredFileDownload } from "@catalyst-v2/core/documents";
import { createAppLayer } from "@catalyst-v2/core/layers";
import { createPrismaClient } from "@catalyst-v2/db";
import { ManagedRuntime } from "effect";
import { describe, it, expect } from "vite-plus/test";

import { all } from "../orm-client";
import {
  guardTestDatabase,
  repositoryRoot,
  testDatabaseUrl,
  urlForDatabase,
} from "./env";
import { seedAdmin } from "./harness";

const digest = (data: Buffer) =>
  createHash("sha256").update(data).digest("hex");

const sql = (url: string, statement: string) =>
  execFileSync(
    "psql",
    ["-XAt", url, "-v", "ON_ERROR_STOP=1", "-c", statement],
    { encoding: "utf-8" }
  ).trim();

const counts = (url: string) =>
  sql(
    url,
    'SELECT (SELECT count(*) FROM institutions),(SELECT count(*) FROM users),(SELECT count(*) FROM files),(SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL)'
  );

const migrate = (cwd: string, url: string) =>
  spawnSync("bunx", ["prisma", "migrate", "deploy"], {
    cwd,
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
    encoding: "utf-8",
  });

const seed = async (url: string, bytes: Buffer, storageKey: string) => {
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const { institutionId } = await seedAdmin(db);
    await db.orm.public.User.createAll(
      ["owner", "other"].map((slug) => ({
        slug,
        email: `${slug}@test.local`,
        institutionId: BigInt(institutionId),
        name: slug,
        givenName: slug,
        surname: "Recovery",
        role: "student" as const,
        status: "active" as const,
      }))
    );

    const owner = await db.orm.public.User.where({
      slug: "owner",
    }).firstOrThrow();

    await db.orm.public.File.create({
      slug: "rehearsal",
      storageKey,
      uploadedById: owner.id,
      originalFilename: "proof.txt",
      mimeType: "text/plain",
      sizeBytes: BigInt(bytes.length),
      checksumSha256: digest(bytes),
      scanStatus: "clean",
    });
  } finally {
    await db.close();
  }
};

const verify = async (url: string, object: string, storageKey: string) => {
  const db = createPrismaClient({ DATABASE_URL: url });
  const runtime = ManagedRuntime.make(createAppLayer(db));

  try {
    const file = await db.orm.public.File.where(all()).firstOrThrow();
    const bytes = readFileSync(object);
    expect(digest(bytes)).toBe(file.checksumSha256);
    expect(BigInt(bytes.length)).toBe(file.sizeBytes);

    const access = async (slug: string) => {
      const user = await db.orm.public.User.where(all()).firstOrThrow();

      return await runtime.runPromise(
        authorizeStoredFileDownload({
          actor: {
            role: "student",
            assignmentId: slug,
            userId: String(user.id),
            scopeId: String(user.institutionId),
            scopeType: "institution",
          },
          grantRole: "student",
          grantUserId: String(file.uploadedById),
          storageKey,
        })
      );
    };

    await expect(access("owner")).resolves.toBe("allow");
    await expect(access("other")).resolves.toBe("not_found");
  } finally {
    await runtime.dispose();
    await db.close();
  }
};

const injectFailure = (
  root: string,
  dir: string,
  source: string,
  object: string
) => {
  cpSync(
    path.join(root, "prisma.config.ts"),
    path.join(dir, "prisma.config.ts")
  );

  for (const part of ["schema", "migrations"]) {
    cpSync(path.join(root, "prisma", part), path.join(dir, "prisma", part), {
      recursive: true,
    });
  }

  const bad = path.join(dir, "prisma/migrations/99999999999999_rehearsal");
  mkdirSync(bad);
  writeFileSync(
    path.join(bad, "migration.sql"),
    "CREATE TABLE rehearsal_partial(id int); COMMIT; SELECT 1/0;"
  );
  rmSync(object);
  const failed = migrate(dir, source);
  expect(
    sql(source, "SELECT to_regclass('public.rehearsal_partial') IS NOT NULL")
  ).toBe("t");
  expect(failed.stderr).toContain("P3018");
  expect(
    sql(
      source,
      'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NULL'
    )
  ).toBe("1");
  expect(existsSync(object)).toBeFalsy();
};

const checkSnapshot = (target: string, before: string, object: string) => {
  expect(counts(target)).toBe(before);
  expect(
    sql(target, "SELECT to_regclass('public.rehearsal_partial') IS NULL")
  ).toBe("t");
  expect(existsSync(object)).toBeFalsy();
};

const rehearse = async () => {
  const base = testDatabaseUrl();
  expect(["localhost", "127.0.0.1"]).toContain(new URL(base).hostname);
  const name = `catalyst_test_recovery_${randomUUID().replaceAll("-", "")}`;
  const source = guardTestDatabase(urlForDatabase(base, name));
  const target = guardTestDatabase(urlForDatabase(base, `${name}_r`));
  const root = path.join(repositoryRoot, "packages/db");
  const dir = mkdtempSync(path.join(root, ".recovery-"));
  const created: string[] = [];

  try {
    const create = (id: string) => {
      sql(base, `CREATE DATABASE "${id}"`);
      created.push(id);
    };

    create(name);
    const deployed = migrate(root, source);
    expect(deployed.status).toBe(0);
    const storageKey = "proof.txt";
    const object = path.join(dir, storageKey);
    const bytes = Buffer.from("Synthetic placement evidence for phase 8.6\n");
    writeFileSync(object, bytes);
    await seed(source, bytes, storageKey);
    const before = counts(source);
    expect(before).toMatch(/^1[|]3[|]1[|][1-9][0-9]*$/u);
    const archive = path.join(dir, "snapshot.dump");
    const backup = path.join(dir, "object.backup");
    execFileSync("pg_dump", ["-Fc", "--no-owner", "-f", archive, source]);
    cpSync(object, backup);
    injectFailure(root, dir, source, object);
    const start = performance.now();
    create(`${name}_r`);
    execFileSync("pg_restore", [
      "--exit-on-error",
      "--no-owner",
      "--no-privileges",
      "-d",
      target,
      archive,
    ]);
    const restored = performance.now();
    checkSnapshot(target, before, object);
    cpSync(backup, object);
    const files = performance.now();
    const redeploy = migrate(root, target);
    expect(redeploy.status).toBe(0);
    expect(redeploy.stdout).toContain("No pending migrations");
    await verify(target, object, storageKey);

    return {
      before,
      after: counts(target),
      sha256: digest(readFileSync(object)),
      databaseMs: restored - start,
      filesAndReconciliationMs: files - restored,
      totalMs: performance.now() - start,
    };
  } finally {
    for (const id of created) {
      sql(base, `DROP DATABASE "${id}" WITH (FORCE)`);
    }

    rmSync(dir, { recursive: true, force: true });
  }
};

describe.runIf(process.env["REHEARSE_RECOVERY"] === "1")(
  "Local recovery",
  () => {
    it("recovers from a failed migration and missing private object", async () => {
      const result = await rehearse();
      expect(result.after).toBe(result.before);
      console.info(result);
    });
  }
);
