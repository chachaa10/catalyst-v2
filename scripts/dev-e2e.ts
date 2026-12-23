import { spawn } from "node:child_process";
import path from "node:path";

import { prepareE2eDatabase } from "../apps/web/test/e2e/database.js";
import {
  baseURL,
  e2eDatabaseUrl,
  e2ePort,
  guardE2eDatabase,
} from "../apps/web/test/e2e/env.js";

prepareE2eDatabase();

const databaseUrl = guardE2eDatabase(e2eDatabaseUrl());

const child = spawn(
  "bunx",
  [
    "vp",
    "dev",
    "--config",
    "vite.e2e.config.ts",
    "--port",
    String(e2ePort),
    "--strictPort",
    "--bypass-lock",
  ],
  {
    cwd: path.join(import.meta.dirname, "..", "apps/web"),
    env: {
      ...process.env,
      BETTER_AUTH_URL: baseURL,
      DATABASE_URL: databaseUrl,
      DATABASE_URL_UNPOOLED: databaseUrl,
    },
    stdio: "inherit",
  }
);

child.on("exit", (code) => {
  process.exit(code ?? 1);
});
