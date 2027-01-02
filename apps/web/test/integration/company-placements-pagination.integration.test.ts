import { listCompanyPlacements } from "@catalyst-v2/core/organizations";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const seedPlacements = async (db: Database) => {
  const { institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const rep = await db.orm.public.User.create({
    email: "placement-rep@test.local",
    givenName: "Placement",
    institutionId: institution,
    name: "Placement Rep",
    role: "company_representative",
    slug: "placement-rep",
    status: "active",
    surname: "Rep",
  });

  const company = await db.orm.public.Company.create({
    address: "Cebu City",
    contactEmail: "hr@pagination.test",
    contactPhone: "032-000-0000",
    employerUserId: rep.id,
    industry: "Information Technology",
    institutionId: institution,
    registeredName: "Pagination Co",
    slug: "pagination-co",
    source: "employer_registered",
    status: "verified",
  });

  const otherRep = await db.orm.public.User.create({
    email: "other-placement-rep@test.local",
    givenName: "Other",
    institutionId: institution,
    name: "Other Rep",
    role: "company_representative",
    slug: "other-placement-rep",
    status: "active",
    surname: "Rep",
  });

  const otherCompany = await db.orm.public.Company.create({
    address: "Manila",
    contactEmail: "hr@other.test",
    contactPhone: "032-000-0001",
    employerUserId: otherRep.id,
    industry: "Information Technology",
    institutionId: institution,
    registeredName: "Other Co",
    slug: "other-co",
    source: "employer_registered",
    status: "verified",
  });

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "2026-1",
    endDate: "2026-12-18",
    institutionId: institution,
    name: "2026-2027 First Semester",
    semester: "first",
    slug: "2026-1",
    startDate: "2026-08-16",
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "bsit",
    totalYearLevels: 4,
  });

  let studentNumber = 0;

  const addPlacement = async (input: {
    companyId?: bigint;
    confirmedAt: Date;
    name: string;
    source?: "external" | "internal";
    slug: string;
  }) => {
    studentNumber += 1;

    const student = await db.orm.public.User.create({
      email: `placement-student-${studentNumber}@test.local`,
      givenName: input.name,
      institutionId: institution,
      name: input.name,
      role: "student",
      slug: `placement-student-${studentNumber}`,
      status: "active",
      surname: "Student",
    });

    const enrollment = await db.orm.public.Enrollment.create({
      programId: program.id,
      slug: `placement-enrollment-${studentNumber}`,
      studentId: student.id,
      termId: term.id,
      yearLevel: 3,
    });

    await db.orm.public.Placement.create({
      companyId: input.companyId ?? company.id,
      confirmedAt: input.confirmedAt,
      enrollmentId: enrollment.id,
      officialCompletionDate: "2027-06-30",
      officialStartDate: "2026-08-17",
      positionTitle: "Software Intern",
      programId: program.id,
      requiredHoursSnapshot: 300,
      slug: input.slug,
      source: input.source ?? "internal",
      status: "completed",
      studentId: student.id,
      supervisorName: "Direct Supervisor",
    });
  };

  await addPlacement({
    confirmedAt: new Date("2026-01-01T00:00:00.000Z"),
    name: "Alpha One",
    slug: "placement-alpha-one",
  });
  await addPlacement({
    confirmedAt: new Date("2026-01-03T00:00:00.000Z"),
    name: "beta two",
    slug: "placement-beta-two",
  });
  await addPlacement({
    confirmedAt: new Date("2026-01-02T00:00:00.000Z"),
    name: "Gamma Three",
    slug: "placement-gamma-three",
  });
  await addPlacement({
    confirmedAt: new Date("2026-01-04T00:00:00.000Z"),
    name: "Alpha Four",
    slug: "placement-alpha-four",
  });
  await addPlacement({
    confirmedAt: new Date("2026-01-05T00:00:00.000Z"),
    name: "100% Literal",
    slug: "placement-literal-percent",
  });
  await addPlacement({
    confirmedAt: new Date("2026-01-06T00:00:00.000Z"),
    name: "External Alpha",
    slug: "placement-external",
    source: "external",
  });
  await addPlacement({
    companyId: otherCompany.id,
    confirmedAt: new Date("2026-01-07T00:00:00.000Z"),
    name: "Other Company Alpha",
    slug: "placement-other-company",
  });

  return {
    actor: {
      assignmentId: rep.slug,
      role: "company_representative" as const,
      scopeId: company.slug,
      scopeType: "company" as const,
      userId: String(rep.id),
    },
    otherCompanyActor: {
      assignmentId: otherRep.slug,
      role: "company_representative" as const,
      scopeId: otherCompany.slug,
      scopeType: "company" as const,
      userId: String(otherRep.id),
    },
  };
};

describe("company placement listing", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("filters student search in SQL with literal wildcard matching and scoping", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, otherCompanyActor } = await seedPlacements(db);

      const all = await run(listCompanyPlacements({ actor, search: "" }));

      const alpha = await run(
        listCompanyPlacements({ actor, search: "ALPHA" })
      );

      const beta = await run(listCompanyPlacements({ actor, search: "two" }));

      const percent = await run(listCompanyPlacements({ actor, search: "%" }));

      const otherCompany = await run(
        listCompanyPlacements({ actor: otherCompanyActor, search: "" })
      );

      const forbidden = await run(
        outcomeOf(
          listCompanyPlacements({
            actor: { ...actor, scopeType: "institution", scopeId: "main" },
            search: "",
          })
        )
      );

      expect({
        all: all.map((row) => row.id),
        alpha: alpha.map((row) => row.id),
        beta: beta.map((row) => row.id),
        percent: percent.map((row) => row.id),
        otherCompany: otherCompany.map((row) => row.id),
        forbidden,
      }).toStrictEqual({
        all: [
          "placement-literal-percent",
          "placement-alpha-four",
          "placement-beta-two",
          "placement-gamma-three",
          "placement-alpha-one",
        ],
        alpha: ["placement-alpha-four", "placement-alpha-one"],
        beta: ["placement-beta-two"],
        percent: ["placement-literal-percent"],
        otherCompany: ["placement-other-company"],
        forbidden: {
          code: "FORBIDDEN",
          message: "The company placements belong to a company account.",
        },
      });
    });
  });

  it("paginates with stable confirmedAt descending order and preserved fields", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedPlacements(db);

      const firstPage = await run(
        listCompanyPlacements({ actor, limit: 2, offset: 0, search: "" })
      );

      const secondPage = await run(
        listCompanyPlacements({ actor, limit: 2, offset: 2, search: "" })
      );

      const lastPage = await run(
        listCompanyPlacements({ actor, limit: 2, offset: 4, search: "" })
      );

      const clamped = await run(
        listCompanyPlacements({ actor, limit: 500, offset: 0, search: "" })
      );

      const offsetOnly = await run(
        listCompanyPlacements({ actor, offset: 3, search: "" })
      );

      expect({
        first: firstPage.map((row) => row.id),
        second: secondPage.map((row) => row.id),
        last: lastPage.map((row) => row.id),
        clamped: clamped.length,
        offsetOnly: offsetOnly.map((row) => row.id),
      }).toStrictEqual({
        first: ["placement-literal-percent", "placement-alpha-four"],
        second: ["placement-beta-two", "placement-gamma-three"],
        last: ["placement-alpha-one"],
        clamped: 5,
        offsetOnly: ["placement-gamma-three", "placement-alpha-one"],
      });

      expect(firstPage[0]).toStrictEqual({
        companyName: "Pagination Co",
        endsAt: "2027-06-30T00:00:00.000Z",
        id: "placement-literal-percent",
        programCode: "BSIT",
        startedAt: "2026-08-17T00:00:00.000Z",
        status: "completed",
        studentName: "100% Literal",
        supervisorName: "Direct Supervisor",
        yearLevel: 3,
      });
    });
  });
});
