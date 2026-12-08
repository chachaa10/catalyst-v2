import { mkdirSync } from "node:fs";

import { request } from "@playwright/test";

import { prepareE2eDatabase } from "./database";
import {
  adminCredentials,
  artifactsDir,
  baseURL,
  databaseNameOf,
  e2eDatabaseUrl,
  storageStatePath,
} from "./env";
import { startStorageStub, stopStorageStub } from "./storage-stub";

const signIn = async () => {
  const context = await request.newContext({ baseURL });

  const response = await context.post("/api/login", {
    data: {
      identifier: adminCredentials.email,
      password: adminCredentials.password,
    },
  });

  if (!response.ok()) {
    throw new Error(
      `The password sign-in failed with ${response.status()}. ${await response.text()}`
    );
  }

  mkdirSync(artifactsDir, { recursive: true });
  await context.storageState({ path: storageStatePath });
  await context.dispose();
};

const globalSetup = async () => {
  prepareE2eDatabase();
  await signIn();
  const storage = await startStorageStub();
  process.stdout.write(
    `The e2e database ${databaseNameOf(e2eDatabaseUrl())} is ready.\n`
  );

  return async () => {
    await stopStorageStub(storage);
  };
};

export default globalSetup;
