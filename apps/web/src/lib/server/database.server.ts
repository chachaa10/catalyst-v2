import {
  createDatabase,
  currentRequestDatabase,
} from "@catalyst-v2/core/database";
import type { Database } from "@catalyst-v2/db";

import { ENV } from "@/env.server";

export { withRequestDatabase } from "@catalyst-v2/core/database";

function createDatabaseProxy(): Database;
function createDatabaseProxy() {
  let standaloneDatabase: Database | undefined;

  const currentDatabase = () => {
    const scoped = currentRequestDatabase();

    if (scoped !== undefined) {
      return scoped;
    }

    standaloneDatabase ??= createDatabase(ENV);

    return standaloneDatabase;
  };

  return new Proxy(
    {},
    {
      has: (...[, property]) => property in currentDatabase(),
      get: (...[, property]) => {
        if (property === "then") {
          return null;
        }

        const client = currentDatabase();

        switch (property) {
          case "orm": {
            return client.orm;
          }

          case "sql": {
            return client.sql;
          }

          case "raw": {
            return client.raw;
          }

          case "enums": {
            return client.enums;
          }

          case "nativeEnums": {
            return client.nativeEnums;
          }

          case "stack": {
            return client.stack;
          }

          case "query": {
            return client.query.bind(client);
          }

          case "execute": {
            return client.execute.bind(client);
          }

          case "prepare": {
            return client.prepare.bind(client);
          }

          case "fragment": {
            return client.fragment.bind(client);
          }

          case "toSql": {
            return client.toSql.bind(client);
          }

          case "connect": {
            return client.connect.bind(client);
          }

          case "close": {
            return client.close.bind(client);
          }

          case "runtime": {
            return client.runtime.bind(client);
          }

          case "transaction": {
            return client.transaction.bind(client);
          }

          case Symbol.asyncDispose: {
            return client[Symbol.asyncDispose].bind(client);
          }

          default: {
            return null;
          }
        }
      },
    }
  );
}

export const db = createDatabaseProxy();

export const createRequestDatabase = () => createDatabase(ENV);
