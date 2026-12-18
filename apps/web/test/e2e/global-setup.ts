import { setTimeout as delay } from "node:timers/promises";

import { chromium } from "@playwright/test";
import type { Page } from "@playwright/test";

import { seedE2eAdminFixture } from "./admin.fixture";
import { prepareE2eDatabase } from "./database";
import {
  baseURL,
  databaseNameOf,
  e2eDatabaseUrl,
  guardE2eDatabase,
} from "./env";
import { startStorageStub, stopStorageStub } from "./storage-stub";

const warmHydration = async (page: Page, attempt: number) => {
  if (attempt >= 240) {
    throw new Error("Timed out waiting for hydration.");
  }

  const toggle = page.getByRole("button", { name: "Toggle theme" });

  try {
    await toggle.click();
  } catch {
    await delay(250);
    await warmHydration(page, attempt + 1);

    return;
  }

  const dark = await page.evaluate(() =>
    document.documentElement.classList.contains("dark")
  );

  if (dark) {
    await toggle.click();

    return;
  }

  await delay(250);
  await warmHydration(page, attempt + 1);
};

const warmDesignSystem = async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  await page.goto(`${baseURL}/design-system`, {
    timeout: 300_000,
    waitUntil: "domcontentloaded",
  });
  await page
    .getByRole("heading", { name: "Design system" })
    .waitFor({ timeout: 300_000 });
  await warmHydration(page, 0);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page
    .getByText("Name is required.", { exact: true })
    .waitFor({ timeout: 300_000 });
  await browser.close();
};

const globalSetup = async () => {
  prepareE2eDatabase();

  const storage = await startStorageStub();

  await seedE2eAdminFixture(guardE2eDatabase(e2eDatabaseUrl()));

  await warmDesignSystem();

  process.stdout.write(
    `The e2e database ${databaseNameOf(e2eDatabaseUrl())} is ready.\n`
  );

  return async () => {
    await stopStorageStub(storage);
  };
};

export default globalSetup;
