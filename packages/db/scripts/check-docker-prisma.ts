import { strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { createPrismaClient, LOCAL_DATABASE_URL } from "@db/index";

void test("deploy migrations through the direct URL and round-trip a row on Docker", async (t) => {
  const database = `catalyst_prisma_${randomUUID().replaceAll("-", "")}`;
  const directUrl = new URL(LOCAL_DATABASE_URL);
  directUrl.hostname = "127.0.0.1";
  directUrl.pathname = `/${database}`;
  const unusedUrl = new URL(directUrl);
  unusedUrl.port = "1";

  execFileSync(
    "docker",
    [
      "--context",
      "default",
      "exec",
      "catalyst-v2-postgres",
      "createdb",
      "-U",
      "postgres",
      "-T",
      "template0",
      database,
    ],
    { stdio: "inherit" }
  );
  execFileSync("bun", ["--no-env-file", "run", "db:migrate:deploy"], {
    cwd: new URL("../", import.meta.url),
    env: {
      ...process.env,

      DATABASE_URL: unusedUrl.toString(),
      DATABASE_URL_UNPOOLED: directUrl.toString(),
    },
    stdio: "inherit",
  });

  const db = createPrismaClient({ DATABASE_URL: directUrl.toString() });
  t.after(async () => {
    await db.close();
  });

  const name = "Docker Prisma smoke test";

  const { id } = await db.orm.public.Institution.create({
    name,
    slug: `docker-prisma-smoke-${randomUUID()}`,
  });

  const row = await db.orm.public.Institution.where({ id }).firstOrThrow();
  strictEqual(row.name, name);
});
