import { AsyncLocalStorage } from "node:async_hooks";

import { createPrismaClient } from "@catalyst-v2/db";
import type { Database } from "@catalyst-v2/db";

import { ENV } from "@/env.server";

const requestDatabase = new AsyncLocalStorage<Database>();

let standaloneDatabase: Database | undefined;

const currentDatabase = () => {
  const scoped = requestDatabase.getStore();

  if (scoped !== undefined) {
    return scoped;
  }

  standaloneDatabase ??= createPrismaClient(ENV);

  return standaloneDatabase;
};

function createDatabaseProxy(): Database;
function createDatabaseProxy() {
  return new Proxy(
    {},
    {
      get: (...traps) => {
        const [, property] = traps;

        if (property === "then") {
          return undefined;
        }

        const client = currentDatabase();
        const value = Reflect.get(client, property);

        return typeof value === "function" ? value.bind(client) : value;
      },
    }
  );
}

export const db = createDatabaseProxy();

export const createRequestDatabase = () => createPrismaClient(ENV);

export const withRequestDatabase = async <A>(
  database: Database,
  use: () => Promise<A>
) => {
  try {
    return await requestDatabase.run(database, use);
  } finally {
    await database.close();
  }
};