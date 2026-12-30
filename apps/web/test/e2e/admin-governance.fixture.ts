import { createPrismaClient } from "@catalyst-v2/db";

import { guardE2eDatabase } from "./env";

export const GOV_TERM_SLUG = "gov-archived-term";
export const GOV_TERM_TITLE = "2051-2052 first";
export const GOV_TERM_NAME = "2051-2052 A.Y. First Semester";
export const GOV_TERM_CODE = "2051-2052-1st";
export const GOV_SECTION_TITLE = "GOVSEC01";

const govArchivedAt = new Date("2052-01-15T12:00:00.000Z");

export const seedAdminGovernanceFixture = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const institution = await db.institution.findUniqueOrThrow({
      where: { slug: "main" },
    });

    const admin = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-admin" },
    });

    const program = await db.program.findUniqueOrThrow({
      where: { slug: "bsce" },
    });

    const termFields = {
      academicYear: "2051-2052",
      archiveReason: "Seeded e2e governance archive fixture.",
      archivedAt: govArchivedAt,
      archivedById: admin.id,
      code: GOV_TERM_CODE,
      createdById: admin.id,
      endDate: new Date("2051-12-18T00:00:00.000Z"),
      institutionId: institution.id,
      name: GOV_TERM_NAME,
      semester: "first" as const,
      startDate: new Date("2051-08-17T00:00:00.000Z"),
      status: "upcoming" as const,
      updatedById: admin.id,
    };

    const term = await db.academicTerm.upsert({
      where: { slug: GOV_TERM_SLUG },
      create: { slug: GOV_TERM_SLUG, ...termFields },
      update: termFields,
    });

    const sectionNumbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

    await Promise.all(
      sectionNumbers.map(async (sectionNumber) => {
        const padded = String(sectionNumber).padStart(2, "0");

        const fields = {
          archiveReason: "Seeded e2e governance archive fixture.",
          archivedAt: govArchivedAt,
          archivedById: admin.id,
          createdById: admin.id,
          generatedName: `GOVSEC${padded}`,
          programId: program.id,
          sectionIdentifier: `GOV${padded}`,
          status: "active" as const,
          termId: term.id,
          updatedById: admin.id,
          yearLevel: 3,
        };

        await db.section.upsert({
          where: { slug: `gov-archived-section-${padded}` },
          create: { slug: `gov-archived-section-${padded}`, ...fields },
          update: fields,
        });
      })
    );

    return { adminId: String(admin.id), term };
  } finally {
    await db.$disconnect();
  }
};

export const withHealthAlert = async (
  databaseUrl: string,
  check: () => Promise<void>
) => {
  const db = createPrismaClient({
    DATABASE_URL: guardE2eDatabase(databaseUrl),
  });

  const settingKey = "health.open_incidents";
  const previous = await db.systemSetting.findUnique({ where: { settingKey } });

  try {
    await db.systemSetting.upsert({
      where: { settingKey },
      create: { settingKey, settingValue: ["backup"] },
      update: { settingValue: ["backup"] },
    });
    await check();
  } finally {
    await (Array.isArray(previous?.settingValue)
      ? db.systemSetting.update({
          where: { settingKey },
          data: { settingValue: previous.settingValue },
        })
      : db.systemSetting.deleteMany({ where: { settingKey } }));
    await db.$disconnect();
  }
};
