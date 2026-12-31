import { seedE2eAdminFixture } from "./admin.fixture";
import { prepareE2eDatabase } from "./database";
import { e2eDatabaseUrl, databaseNameOf, guardE2eDatabase } from "./env";

const globalSetup = async () => {
  prepareE2eDatabase();

  await seedE2eAdminFixture(guardE2eDatabase(e2eDatabaseUrl()));

  process.stdout.write(
    `The e2e database ${databaseNameOf(e2eDatabaseUrl())} is ready.\n`
  );
};

export default globalSetup;
