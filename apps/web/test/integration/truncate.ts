import type { Database } from "@catalyst-v2/db";

export const truncateTestDatabase = async (db: Database) => {
  const tables = await db.$queryRaw<{ table_name: string }[]>`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
  `;

  if (tables.length === 0) {
    return;
  }

  const names = tables.map((row) => `"public"."${row.table_name}"`).join(", ");

  await db.$executeRawUnsafe(
    `TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`
  );
};
