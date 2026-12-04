import type { Database } from "@catalyst-v2/db";

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

const INSTITUTION_NAME = "La Concepcion College";

export interface AcademicsSeed {
  readonly institutionId: string;
  readonly termCode: string;
  readonly termId: string;
}

export const seedAcademics = async (db: Database) => {
  const existing = await db.institution.findFirst({
    where: { name: INSTITUTION_NAME },
  });

  const institutionId = existing?.id ?? unique("institution");

  if (!existing) {
    await db.institution.create({
      data: {
        id: institutionId,
        name: INSTITUTION_NAME,
        timeZone: "Asia/Manila",
      },
    });
  }

  const termId = unique("term");
  const termCode = unique("2026-1T");
  await db.term.create({
    data: {
      code: termCode,
      endsAt: new Date("2026-12-20T00:00:00.000Z"),
      id: termId,
      institutionId,
      name: "First Semester",
      startsAt: new Date("2026-08-01T00:00:00.000Z"),
      state: "planned",
    },
  });

  return { institutionId, termCode, termId };
};

export const seedPlannedTerm = async (
  db: Database,
  institutionId: string,
  code: string
) => {
  const termId = unique("term");
  await db.term.create({
    data: {
      code,
      endsAt: new Date("2027-03-31T00:00:00.000Z"),
      id: termId,
      institutionId,
      name: "Second Semester",
      startsAt: new Date("2027-01-05T00:00:00.000Z"),
      state: "planned",
    },
  });

  return termId;
};
