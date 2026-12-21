import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { LOCAL_DATABASE_URL } from "@catalyst-v2/db";

import { loadEnvFile } from "../load-env";

export const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");

const appRoot = path.join(repositoryRoot, "apps/web");

loadEnvFile(path.join(appRoot, ".env.local"));

loadEnvFile(path.join(repositoryRoot, ".env"));

export const e2ePort = Number(process.env["E2E_PORT"] ?? "4173");

export const baseURL = `http://localhost:${e2ePort}`;

const e2eDatabasePrefix = "catalyst_e2e_";

const checkoutKey = createHash("sha1").update(repositoryRoot).digest("hex");

export const e2eDatabaseName =
  process.env["E2E_DATABASE_NAME"] ??
  `${e2eDatabasePrefix}${checkoutKey.slice(0, 8)}`;

export const baseDatabaseUrl = () =>
  process.env["E2E_DATABASE_URL"] ?? LOCAL_DATABASE_URL;

export const databaseNameOf = (url: string) =>
  decodeURIComponent(new URL(url).pathname.replace(/^\//u, ""));

export const e2eDatabaseUrl = () => {
  const url = new URL(baseDatabaseUrl());
  url.pathname = `/${e2eDatabaseName}`;

  return url.toString();
};

const developmentDatabaseName = () => {
  const file = path.join(appRoot, ".env.local");

  if (existsSync(file)) {
    for (const line of readFileSync(file, "utf-8").split("\n")) {
      const match = /^DATABASE_URL="?(?<value>[^"]+)"?$/u.exec(line.trim());
      const value = match?.groups?.["value"];

      if (value !== undefined && value !== "") {
        return databaseNameOf(value);
      }
    }
  }

  return databaseNameOf(LOCAL_DATABASE_URL);
};

export const guardE2eDatabase = (url: string = e2eDatabaseUrl()) => {
  const name = databaseNameOf(url);

  if (!name.startsWith(e2eDatabasePrefix)) {
    throw new Error(
      `Refuse to run: "${name}" is not an e2e database. Use ${e2eDatabasePrefix}<key>.`
    );
  }

  if (name === developmentDatabaseName()) {
    throw new Error(
      "Refuse to run: the e2e database is the development database."
    );
  }

  return url;
};
