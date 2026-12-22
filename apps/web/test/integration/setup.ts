import { createPrismaClient } from "@db/index";
import { afterAll, beforeAll } from "vite-plus/test";

import { testDatabaseUrl } from "./env";
import { truncateTestDatabase } from "./truncate";

const db = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });

beforeAll(async () => {
  await truncateTestDatabase(db);
});

afterAll(async () => {
  await truncateTestDatabase(db);
  await db.$disconnect();
});
