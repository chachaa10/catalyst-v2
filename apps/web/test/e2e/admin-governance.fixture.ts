import { createPrismaClient } from "@catalyst-v2/db";

import { all } from "../orm-client";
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
    const institution = await db.orm.public.Institution.where({
      slug: "main",
    }).firstOrThrow();

    const admin = await db.orm.public.User.where({
      slug: "e2e-admin",
    }).firstOrThrow();

    const program = await db.orm.public.Program.where({
      slug: "bsce",
    }).firstOrThrow();

    const termFields = {
      academicYear: "2051-2052",
      archiveReason: "Seeded e2e governance archive fixture.",
      archivedAt: govArchivedAt,
      archivedById: admin.id,
      code: GOV_TERM_CODE,
      createdById: admin.id,
      endDate: "2051-12-18",
      institutionId: institution.id,
      name: GOV_TERM_NAME,
      semester: "first" as const,
      startDate: "2051-08-17",
      status: "upcoming" as const,
      updatedById: admin.id,
    };

    const term = await db.orm.public.AcademicTerm.upsert({
      create: { slug: GOV_TERM_SLUG, ...termFields },
      update: termFields,
      conflictOn: ["slug"],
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

        await db.orm.public.Section.upsert({
          create: { slug: `gov-archived-section-${padded}`, ...fields },
          update: fields,
          conflictOn: ["slug"],
        });
      })
    );

    return { adminId: String(admin.id), term };
  } finally {
    await db.close();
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
  const previous = await db.orm.public.SystemSetting.where(all()).first();

  try {
    await db.orm.public.SystemSetting.upsert({
      create: { settingKey, settingValue: ["backup"] },
      update: { settingValue: ["backup"] },
      conflictOn: ["settingKey"],
    });
    await check();
  } finally {
    await (Array.isArray(previous?.settingValue)
      ? db.orm.public.SystemSetting.where(all()).updateFirst({
          settingValue: previous.settingValue,
        })
      : db.orm.public.SystemSetting.where(all()).deleteAll());
    await db.close();
  }
};
