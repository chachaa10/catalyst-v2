import type { DatabaseClient } from "@catalyst-v2/db";

export const truncateTestDatabase = async (db: DatabaseClient) => {
  const tables = await db.query(
    db.raw.sql`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `
      .returnsRow({ table_name: "pg/text@1" })
      .build()
  );

  if (tables.length === 0) {
    return;
  }

  const names = tables.map((row) => `"public"."${row.table_name}"`).join(", ");
  const statement = `TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`;

  const template: TemplateStringsArray = Object.assign([statement], {
    raw: [statement],
  });

  await db.execute(db.raw.sql(template).affectedCount().build());
};
