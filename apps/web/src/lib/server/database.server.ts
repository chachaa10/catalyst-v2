import { createDatabase, currentRequestDatabase } from "@catalyst-v2/core/database";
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
      get: (...traps) => {
        const [, property] = traps;

        if (property === "then") {
          return;
        }

        const client = currentDatabase();
        const value = Reflect.get(client, property);

        return typeof value === "function" ? value.bind(client) : value;
      },
    }
  );
}

export const db = createDatabaseProxy();

export const createRequestDatabase = () => createDatabase(ENV);
