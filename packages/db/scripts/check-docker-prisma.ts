import { strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { createPrismaClient, LOCAL_DATABASE_URL } from "../src/index";

test("deploy migrations through the direct URL and round-trip a row on Docker", async (t) => {
  const database = `catalyst_prisma_${randomUUID().replaceAll("-", "")}`;
  const directUrl = new URL(LOCAL_DATABASE_URL);
  directUrl.hostname = "127.0.0.1";
  directUrl.pathname = `/${database}`;
  const unusedUrl = new URL(directUrl);
  unusedUrl.port = "1";

  // Use the named Compose container, not a database from the environment.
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
      // Fail if Prisma selects the runtime URL instead of the direct URL.
      DATABASE_URL: unusedUrl.toString(),
      DATABASE_URL_UNPOOLED: directUrl.toString(),
    },
    stdio: "inherit",
  });

  const db = createPrismaClient({ DATABASE_URL: directUrl.toString() });
  t.after(() => db.$disconnect());

  const name = "Docker Prisma smoke test";
  const { id } = await db.institution.create({ data: { name } });
  const row = await db.institution.findUniqueOrThrow({ where: { id } });
  strictEqual(row.name, name);
});
