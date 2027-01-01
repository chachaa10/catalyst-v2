import type { Database } from "@db/index";

const RESET_SQL = `DO $$
DECLARE
  target_tables text;
BEGIN
  SELECT string_agg(format('%I.%I', schemaname, tablename), ', ')
  INTO target_tables
  FROM pg_tables
  WHERE schemaname = 'public' AND tablename <> '_prisma_migrations';

  IF target_tables IS NOT NULL THEN
    EXECUTE 'TRUNCATE TABLE ' || target_tables || ' RESTART IDENTITY CASCADE';
  END IF;
END $$;`;

export const resetSeedData = async (prisma: Database) => {
  const template: TemplateStringsArray = Object.assign([RESET_SQL], {
    raw: [RESET_SQL],
  });

  await prisma.execute(prisma.raw.sql(template).affectedCount().build());
};
