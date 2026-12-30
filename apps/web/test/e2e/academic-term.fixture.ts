import { createPrismaClient } from "@catalyst-v2/db";
import type { Database } from "@catalyst-v2/db";

import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

export const withE2eDatabase = async <A>(run: (db: Database) => Promise<A>) => {
  const db = createPrismaClient({
    DATABASE_URL: guardE2eDatabase(e2eDatabaseUrl()),
  });

  try {
    return await run(db);
  } finally {
    await db.close();
  }
};

export const seedUpcomingTerm = async (
  db: Database,
  input: { code: string; name: string; year: number }
) => {
  const institution = await db.orm.public.Institution.where({
    slug: "main",
  }).firstOrThrow();

  return await db.orm.public.AcademicTerm.create({
    academicYear: `${input.year}-${input.year + 1}`,
    code: input.code,
    endDate: new Date(`${input.year}-12-18T00:00:00.000Z`)
      .toISOString()
      .slice(0, 10),
    institutionId: institution.id,
    name: input.name,
    semester: "first",
    slug: input.code,
    startDate: new Date(`${input.year}-08-16T00:00:00.000Z`)
      .toISOString()
      .slice(0, 10),
    status: "upcoming",
  });
};
