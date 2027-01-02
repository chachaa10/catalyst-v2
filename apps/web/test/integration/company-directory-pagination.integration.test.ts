import assert from "node:assert/strict";

import type { Actor } from "@catalyst-v2/core/identity";
import {
  listCompanies,
  listCompaniesPage,
  listCompanyDirectory,
  listCompanyDirectoryPage,
} from "@catalyst-v2/core/organizations";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const companyStatuses = [
  "verified",
  "pending_verification",
  "rejected",
] as const;

interface SeedCompanyInput {
  archivedAt?: Date | null;
  archiveReason?: string | null;
  institutionId: bigint;
  name: string;
  slug: string;
  status:
    | "archived"
    | "draft"
    | "pending_verification"
    | "rejected"
    | "verified";
  statusReason?: string | null;
}

const seedCompany = async (db: Database, input: SeedCompanyInput) =>
  await db.orm.public.Company.create({
    address: "Bench Address",
    archivedAt: input.archivedAt ?? null,
    archiveReason: input.archiveReason ?? null,
    contactEmail: `${input.slug}@example.test`,
    contactPhone: "+63 2 555 0100",
    industry: "Technology",
    institutionId: input.institutionId,
    registeredName: input.name,
    slug: input.slug,
    source: "employer_registered",
    status: input.status,
    statusReason: input.statusReason ?? null,
  });

const makeUser = async (
  db: Database,
  institutionId: bigint,
  input: {
    email: string;
    name: string;
    role: "admin" | "auditor" | "company_representative" | "student";
    slug: string;
  }
) =>
  await db.orm.public.User.create({
    email: input.email,
    givenName: "Test",
    institutionId,
    name: input.name,
    role: input.role,
    slug: input.slug,
    status: "active",
    surname: input.name,
  });

const actorOf = (
  user: { id: bigint; slug: string },
  role: Actor["role"],
  scopeId: string,
  scopeType: Actor["scopeType"]
) =>
  ({
    assignmentId: user.slug,
    role,
    scopeId,
    scopeType,
    userId: String(user.id),
  }) satisfies Actor;

describe("company directory pagination", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("pages admin companies with the same rows, fields, filters, ordering and totals as the full list", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor: adminActor, institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);
      const now = new Date("2026-12-01T08:00:00.000Z");

      const auditor = await makeUser(db, institution, {
        email: "admin-page-auditor@test.local",
        name: "Page Auditor",
        role: "auditor",
        slug: "admin-page-auditor",
      });

      const employer = await makeUser(db, institution, {
        email: "admin-page-employer@test.local",
        name: "Page Employer",
        role: "company_representative",
        slug: "admin-page-employer",
      });

      const first = await seedCompany(db, {
        institutionId: institution,
        name: "Company 01",
        slug: "company-01",
        status: "verified",
      });

      await db.orm.public.Company.where({ id: first.id }).updateFirst({
        employerUserId: employer.id,
      });
      await db.orm.public.CompanyRepresentative.createAll([
        {
          companyId: first.id,
          email: "first-rep@example.test",
          fullName: "First Representative",
          isAuthorizedRepresentative: true,
          jobTitle: "Director",
          slug: "company-01-rep-1",
          status: "active",
          userId: employer.id,
        },
        {
          companyId: first.id,
          email: "second-rep@example.test",
          fullName: "Second Representative",
          isAuthorizedRepresentative: false,
          jobTitle: "Manager",
          slug: "company-01-rep-2",
          status: "active",
          userId: null,
        },
        {
          companyId: first.id,
          email: "inactive-rep@example.test",
          fullName: "Inactive Representative",
          isAuthorizedRepresentative: false,
          jobTitle: "Former Manager",
          slug: "company-01-rep-3",
          status: "replaced",
          userId: null,
        },
      ]);

      const student = await makeUser(db, institution, {
        email: "admin-page-student@test.local",
        name: "Page Student",
        role: "student",
        slug: "admin-page-student",
      });

      await db.orm.public.StudentProfile.create({
        studentId: "20269002",
        userId: student.id,
      });

      const program = await db.orm.public.Program.create({
        abbreviation: "BSIT",
        institutionId: institution,
        name: "BS Information Technology",
        ojtStartYear: 3,
        requiredHoursDefault: 300,
        slug: "admin-page-program",
        totalYearLevels: 4,
      });

      await db.orm.public.Placement.createAll([
        {
          companyId: first.id,
          confirmedAt: now,
          positionTitle: "Internal One",
          programId: program.id,
          requiredHoursSnapshot: 300,
          slug: "company-01-placement-1",
          source: "internal",
          status: "completed",
          studentId: student.id,
        },
        {
          companyId: first.id,
          confirmedAt: now,
          positionTitle: "Internal Two",
          programId: program.id,
          requiredHoursSnapshot: 300,
          slug: "company-01-placement-2",
          source: "internal",
          status: "completed",
          studentId: student.id,
        },
        {
          companyId: first.id,
          confirmedAt: now,
          positionTitle: "External",
          programId: program.id,
          requiredHoursSnapshot: 300,
          slug: "company-01-placement-3",
          source: "external",
          status: "completed",
          studentId: student.id,
        },
      ]);
      await db.orm.public.Posting.createAll(
        [0, 1, 2].map((index) => ({
          availableSlots: 2,
          companyId: first.id,
          createdById: auditor.id,
          deadline: "2027-01-15",
          description: "Company page posting description.",
          expectedStartDate: "2027-02-01",
          location: "Manila",
          positionTitle: `Posting ${index}`,
          slug: `company-01-posting-${index}`,
          status: "draft" as const,
          workArrangement: "onsite" as const,
        }))
      );

      await Promise.all(
        [...Array.from({ length: 24 }).keys()].map(async (offset) => {
          const index = offset + 2;
          const suffix = String(index).padStart(2, "0");

          return await seedCompany(db, {
            institutionId: institution,
            name: `Company ${suffix}`,
            slug: `company-${suffix}`,
            status:
              companyStatuses[(index - 1) % companyStatuses.length] ??
              "verified",
          });
        })
      );

      await seedCompany(db, {
        archivedAt: now,
        archiveReason: "Closed",
        institutionId: institution,
        name: "Archived Company",
        slug: "archived-company",
        status: "archived",
      });

      const full = await run(listCompanies({ actor: adminActor, search: "" }));

      const expected = [10, 20, 25].map((end, index) => ({
        page: index + 1,
        rows: full.slice(index * 10, end).map((row) => row.id),
      }));

      const pages = await Promise.all(
        [1, 2, 3, 99].map(
          async (page) =>
            await run(
              listCompaniesPage({
                actor: adminActor,
                page,
                search: "",
                size: 10,
              })
            )
        )
      );

      assert.equal(full.length, 25);
      assert.deepEqual(
        pages.slice(0, 3).map((page) => ({
          page: page.page,
          pageCount: page.pageCount,
          rows: page.rows.map((row) => row.id),
          size: page.size,
          total: page.total,
        })),
        expected.map((entry) => ({
          page: entry.page,
          pageCount: 3,
          rows: entry.rows,
          size: 10,
          total: 25,
        }))
      );
      assert.equal(pages[3]?.page, 3);
      assert.deepEqual(
        pages[3]?.rows.map((row) => row.id),
        expected[2]?.rows
      );

      const firstRow = pages[0]?.rows.find((row) => row.id === "company-01");
      assert.deepEqual(firstRow, {
        accreditation: "active",
        activePlacements: 3,
        id: "company-01",
        industry: "Technology",
        members: 3,
        name: "Company 01",
        postings: 3,
        status: "approved",
      });

      const searchedFull = await run(
        listCompanies({ actor: adminActor, search: "25" })
      );

      const searchedPage = await run(
        listCompaniesPage({
          actor: adminActor,
          page: 1,
          search: "25",
          size: 10,
        })
      );

      assert.deepEqual(searchedPage.rows, searchedFull);
      assert.equal(searchedPage.total, searchedFull.length);
      assert.deepEqual(
        searchedPage.rows.map((row) => row.name),
        ["Company 25"]
      );

      const pendingFull = await run(
        listCompanies({ actor: adminActor, search: "", status: "pending" })
      );

      const pendingPage = await run(
        listCompaniesPage({
          actor: adminActor,
          page: 1,
          search: "",
          size: 10,
          status: "pending",
        })
      );

      assert.equal(pendingPage.total, pendingFull.length);
      assert.deepEqual(pendingPage.rows, pendingFull.slice(0, 10));
      assert.ok(pendingPage.rows.every((row) => row.status === "pending"));

      const repActor = actorOf(
        employer,
        "company_representative",
        "company-01",
        "company"
      );

      const ownPage = await run(
        listCompaniesPage({ actor: repActor, page: 1, search: "", size: 10 })
      );

      assert.equal(ownPage.total, 1);
      assert.equal(ownPage.rows[0]?.id, "company-01");
      assert.equal(ownPage.rows[0]?.activePlacements, 2);
      assert.equal(ownPage.rows[0]?.members, 3);

      const unscopedRepPage = await run(
        listCompaniesPage({
          actor: { ...repActor, scopeId: "" },
          page: 1,
          search: "",
          size: 10,
        })
      );

      assert.deepEqual(
        {
          page: unscopedRepPage.page,
          pageCount: unscopedRepPage.pageCount,
          rows: unscopedRepPage.rows,
          total: unscopedRepPage.total,
        },
        { page: 1, pageCount: 1, rows: [], total: 0 }
      );
    });
  });

  it("pages the auditor company directory with filters, activity, totals and role scope", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor: adminActor, institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);

      const otherInstitution = await db.orm.public.Institution.create({
        name: "Other Institution",
        slug: "other-institution",
      });

      const auditor = await makeUser(db, institution, {
        email: "directory-auditor@test.local",
        name: "Directory Auditor",
        role: "auditor",
        slug: "directory-auditor",
      });

      const auditorActor = actorOf(
        auditor,
        "auditor",
        institutionId,
        "institution"
      );

      const activity = new Date("2026-12-10T09:30:00.000Z");

      const first = await seedCompany(db, {
        institutionId: institution,
        name: "Directory 01",
        slug: "directory-01",
        status: "pending_verification",
      });

      await db.orm.public.Posting.create({
        availableSlots: 2,
        companyId: first.id,
        createdAt: activity,
        createdById: auditor.id,
        deadline: "2027-01-15",
        description: "Activity posting.",
        expectedStartDate: "2027-02-01",
        location: "Manila",
        positionTitle: "Activity Posting",
        slug: "directory-01-posting",
        status: "draft",
        updatedAt: activity,
        workArrangement: "onsite",
      });
      await seedCompany(db, {
        institutionId: institution,
        name: "Directory Draft",
        slug: "directory-draft",
        status: "draft",
      });
      await seedCompany(db, {
        archivedAt: activity,
        archiveReason: "Closed operations",
        institutionId: institution,
        name: "Directory Archived",
        slug: "directory-archived",
        status: "archived",
      });

      const directoryStatuses = [...companyStatuses, "archived" as const];

      await Promise.all(
        [...Array.from({ length: 22 }).keys()].map(async (offset) => {
          const index = offset + 2;
          const suffix = String(index).padStart(2, "0");

          return await seedCompany(db, {
            institutionId: institution,
            name: `Directory ${suffix}`,
            slug: `directory-${suffix}`,
            status:
              directoryStatuses[(index - 1) % directoryStatuses.length] ??
              "verified",
          });
        })
      );

      await seedCompany(db, {
        institutionId: otherInstitution.id,
        name: "Directory Other",
        slug: "directory-other",
        status: "verified",
      });

      const full = await run(
        listCompanyDirectory({ actor: auditorActor, search: "" })
      );

      const pages = await Promise.all(
        [1, 2, 3, 99].map(
          async (page) =>
            await run(
              listCompanyDirectoryPage({
                actor: auditorActor,
                page,
                search: "",
                size: 10,
              })
            )
        )
      );

      assert.equal(full.length, 24);
      assert.ok(full.every((row) => row.id !== "directory-draft"));
      assert.ok(full.every((row) => row.id !== "directory-other"));
      assert.deepEqual(
        pages.slice(0, 3).map((page) => ({
          page: page.page,
          pageCount: page.pageCount,
          rows: page.rows.map((row) => row.id),
          size: page.size,
          total: page.total,
        })),
        [0, 1, 2].map((index) => ({
          page: index + 1,
          pageCount: 3,
          rows: full.slice(index * 10, index * 10 + 10).map((row) => row.id),
          size: 10,
          total: 24,
        }))
      );
      assert.equal(pages[3]?.page, 3);
      assert.deepEqual(
        pages[3]?.rows.map((row) => row.id),
        full.slice(20).map((row) => row.id)
      );

      const firstRow = pages[0]?.rows.find((row) => row.id === "directory-01");
      assert.equal(firstRow?.lastRecruitmentActivityAt, activity.toISOString());
      assert.equal(firstRow?.status, "pending_verification");

      const searchedFull = await run(
        listCompanyDirectory({ actor: auditorActor, search: "Directory 0" })
      );

      const searchedPage = await run(
        listCompanyDirectoryPage({
          actor: auditorActor,
          page: 1,
          search: "Directory 0",
          size: 10,
        })
      );

      assert.equal(searchedPage.total, searchedFull.length);
      assert.deepEqual(searchedPage.rows, searchedFull.slice(0, 10));

      const archivedFull = await run(
        listCompanyDirectory({
          actor: auditorActor,
          search: "",
          status: "archived",
        })
      );

      const archivedPage = await run(
        listCompanyDirectoryPage({
          actor: auditorActor,
          page: 1,
          search: "",
          size: 10,
          status: "archived",
        })
      );

      assert.equal(archivedPage.total, archivedFull.length);
      assert.deepEqual(archivedPage.rows, archivedFull.slice(0, 10));
      assert.ok(archivedPage.rows.every((row) => row.status === "archived"));

      const denied = await run(
        listCompanyDirectoryPage({
          actor: adminActor,
          page: 1,
          search: "",
          size: 10,
        })
      );

      assert.deepEqual(
        {
          page: denied.page,
          pageCount: denied.pageCount,
          rows: denied.rows,
          total: denied.total,
        },
        { page: 1, pageCount: 1, rows: [], total: 0 }
      );
    });
  });
});
