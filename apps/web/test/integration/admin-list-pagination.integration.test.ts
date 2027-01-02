import {
  listSectionCoursesPage,
  listSectionsPage,
  listTermsPage,
  readOperationalList,
  readOperationalListPage,
} from "@catalyst-v2/core/academics";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  listStaffAccountsPage,
  listStaffAccounts,
} from "@catalyst-v2/core/identity";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";
import type { TestSuite } from "./harness";

type Run = TestSuite["run"];

const seedProgram = async (
  db: TestSuite["db"],
  institutionId: bigint,
  n: number
) =>
  await db.orm.public.Program.create({
    abbreviation: `P${n}`,
    institutionId,
    major: null,
    name: `Program ${n}`,
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: `p${n}`,
    status: "active",
    totalYearLevels: 4,
  });

const seedTerms = async (
  db: TestSuite["db"],
  institutionId: bigint,
  count: number
) =>
  await db.orm.public.AcademicTerm.createAll(
    Array.from({ length: count }, (_, i) => {
      const year = 2030 + i;
      return {
        academicYear: `${year}-${year + 1}`,
        code: `T${year}`,
        endDate: new Date(`${year}-12-18T00:00:00.000Z`),
        institutionId,
        name: `${year}-${year + 1} A.Y. First Semester`,
        semester: "first" as const,
        slug: `T${year}`,
        startDate: new Date(`${year}-08-16T00:00:00.000Z`),
        status: "upcoming" as const,
      };
    })
  );

describe("admin list pagination", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("pages and filters terms and sections on the server and clamps out-of-range pages", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);
      const program = await seedProgram(db, institution, 1);
      const terms = await seedTerms(db, institution, 12);
      const letters = "ABCDEFGHIJKLMNOPQRSTUVWXY";

      await db.orm.public.Section.createAll(
        [...letters].map((letter, i) => ({
          generatedName: `P13${letter}`,
          programId: program.id,
          sectionIdentifier: letter,
          slug: `section-${String(i).padStart(2, "0")}`,
          status: "active" as const,
          termId: terms[0]!.id,
          yearLevel: 3,
        }))
      );

      const termPage1 = await run(
        listTermsPage({
          actor,
          archive: "",
          page: 1,
          search: "",
          size: 10,
          state: "",
        })
      );
      const termPage2 = await run(
        listTermsPage({
          actor,
          archive: "",
          page: 2,
          search: "",
          size: 10,
          state: "",
        })
      );
      const termClamped = await run(
        listTermsPage({
          actor,
          archive: "",
          page: 99,
          search: "",
          size: 10,
          state: "all",
        })
      );
      const termSearch = await run(
        listTermsPage({
          actor,
          archive: "",
          page: 1,
          search: "T2033",
          size: 10,
          state: "",
        })
      );

      expect({
        page1: {
          page: termPage1.page,
          pageCount: termPage1.pageCount,
          rows: termPage1.rows.length,
          total: termPage1.total,
        },
        page2: {
          page: termPage2.page,
          rows: termPage2.rows.length,
          total: termPage2.total,
        },
        clamped: {
          page: termClamped.page,
          rows: termClamped.rows.length,
          total: termClamped.total,
        },
        search: {
          codes: termSearch.rows.map((row) => row.code),
          total: termSearch.total,
        },
      }).toStrictEqual({
        page1: { page: 1, pageCount: 2, rows: 10, total: 12 },
        page2: { page: 2, rows: 2, total: 12 },
        clamped: { page: 2, rows: 2, total: 12 },
        search: { codes: ["T2033"], total: 1 },
      });

      const sectionPage1 = await run(
        listSectionsPage({
          actor,
          archive: "",
          page: 1,
          programCode: "",
          search: "",
          size: 10,
          termCode: "",
        })
      );
      const sectionPage3 = await run(
        listSectionsPage({
          actor,
          archive: "",
          page: 3,
          programCode: "",
          search: "",
          size: 10,
          termCode: "",
        })
      );
      const sectionClamped = await run(
        listSectionsPage({
          actor,
          archive: "",
          page: 99,
          programCode: "",
          search: "",
          size: 10,
          termCode: "",
        })
      );
      const sectionSearch = await run(
        listSectionsPage({
          actor,
          archive: "",
          page: 1,
          programCode: "p1",
          search: "P13M",
          size: 10,
          termCode: terms[0]!.slug,
        })
      );

      expect({
        page1: {
          page: sectionPage1.page,
          pageCount: sectionPage1.pageCount,
          rows: sectionPage1.rows.length,
          total: sectionPage1.total,
        },
        page3: {
          page: sectionPage3.page,
          rows: sectionPage3.rows.length,
          total: sectionPage3.total,
        },
        clamped: {
          page: sectionClamped.page,
          rows: sectionClamped.rows.length,
          total: sectionClamped.total,
        },
        search: {
          codes: sectionSearch.rows.map((row) => row.code),
          total: sectionSearch.total,
        },
      }).toStrictEqual({
        page1: { page: 1, pageCount: 3, rows: 10, total: 25 },
        page3: { page: 3, rows: 5, total: 25 },
        clamped: { page: 3, rows: 5, total: 25 },
        search: { codes: ["P13M"], total: 1 },
      });
    });
  });

  it("pages and searches staff accounts while keeping exceptions separate and denying non-admins", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);

      const staffInputs = Array.from({ length: 27 }, (_, i) => {
        const n = String(i).padStart(4, "0");
        const role = i % 3 === 0 ? ("auditor" as const) : ("adviser" as const);
        const deactivated = i < 8;
        return {
          banned: deactivated,
          email: `staff${n}@test.local`,
          givenName: "Staff",
          institutionId: institution,
          name: `Staff ${n}`,
          role,
          slug: `staff-${n}`,
          status: deactivated ? ("deactivated" as const) : ("active" as const),
          surname: "Member",
        };
      });
      const created = await db.orm.public.User.createAll(staffInputs);
      const deniedActor: Actor = {
        assignmentId: created[0]!.slug,
        role: "adviser",
        scopeId: institutionId,
        scopeType: "institution",
        userId: String(created[0]!.id),
      };

      const page1 = await run(
        listStaffAccountsPage({ actor, page: 1, search: "", size: 10 })
      );
      const page3 = await run(
        listStaffAccountsPage({ actor, page: 3, search: "", size: 10 })
      );
      const clamped = await run(
        listStaffAccountsPage({ actor, page: 99, search: "", size: 10 })
      );
      const byName = await run(
        listStaffAccountsPage({
          actor,
          page: 1,
          search: "Staff 0005",
          size: 10,
        })
      );
      const byRole = await run(
        listStaffAccountsPage({
          actor,
          page: 1,
          search: "auditor",
          size: 50,
        })
      );
      const byState = await run(
        listStaffAccountsPage({
          actor,
          page: 1,
          search: "deactivated",
          size: 50,
        })
      );
      const denied = await run(
        outcomeOf(
          listStaffAccountsPage({
            actor: deniedActor,
            page: 1,
            search: "",
            size: 10,
          })
        )
      );
      const allStaff = await run(listStaffAccounts({ actor }));

      expect({
        page1: {
          page: page1.page,
          pageCount: page1.pageCount,
          rows: page1.rows.length,
          total: page1.total,
        },
        page3: { page: page3.page, rows: page3.rows.length },
        clamped: { page: clamped.page, rows: clamped.rows.length },
        byName: {
          names: byName.rows.map((row) => row.name),
          total: byName.total,
        },
        byRole: {
          total: byRole.total,
          auditors: byRole.rows.filter((row) => row.role === "auditor").length,
        },
        byState: {
          states: [...new Set(byState.rows.map((row) => row.state))],
          total: byState.total,
        },
        exceptions: page1.exceptions.length,
        searchKeepsExceptions: byRole.exceptions.length,
        denied,
        allStaffTotal: allStaff.length,
      }).toStrictEqual({
        page1: { page: 1, pageCount: 3, rows: 10, total: 28 },
        page3: { page: 3, rows: 8 },
        clamped: { page: 3, rows: 8 },
        byName: { names: ["Staff 0005"], total: 1 },
        byRole: { total: 9, auditors: 9 },
        byState: { states: ["deactivated"], total: 8 },
        exceptions: 8,
        searchKeepsExceptions: 8,
        denied: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        allStaffTotal: 28,
      });
    });
  });

  it("pages section courses with student counts and operational lists without changing full export rows", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);
      const admin = await db.orm.public.User.where({
        slug: "test-admin",
      }).firstOrThrow();
      const [programOne, programTwo] = await Promise.all([
        seedProgram(db, institution, 1),
        seedProgram(db, institution, 2),
      ]);
      const term = (await seedTerms(db, institution, 1))[0]!;
      const letters = "ABCDEFGHIJKLMNO";
      const sections = await db.orm.public.Section.createAll(
        [...letters].map((letter, i) => ({
          generatedName: `P13${letter}`,
          programId: programOne.id,
          sectionIdentifier: letter,
          slug: `section-${letter}`,
          status: "active" as const,
          termId: term.id,
          yearLevel: 3,
        }))
      );
      const advisers = await db.orm.public.User.createAll(
        Array.from({ length: 3 }, (_, i) => ({
          email: `adviser-${i}@test.local`,
          givenName: "List",
          institutionId: institution,
          name: `List Adviser ${i}`,
          role: "adviser" as const,
          slug: `list-adviser-${i}`,
          status: "active" as const,
          surname: "Adviser",
        }))
      );

      await db.orm.public.AdviserAssignment.createAll([
        ...sections.map((section, i) => ({
          adviserId: advisers[i % advisers.length]!.id,
          assignedById: admin.id,
          programId: null,
          revokedAt: null,
          sectionId: section.id,
          slug: `course-${String(i).padStart(2, "0")}`,
          status: "active" as const,
          termId: term.id,
        })),
        {
          adviserId: advisers[0]!.id,
          assignedById: admin.id,
          programId: programOne.id,
          revokedAt: null,
          sectionId: null,
          slug: "program-course-one",
          status: "active" as const,
          termId: term.id,
        },
        {
          adviserId: advisers[1]!.id,
          assignedById: admin.id,
          programId: programTwo.id,
          revokedAt: null,
          sectionId: null,
          slug: "program-course-two",
          status: "active" as const,
          termId: term.id,
        },
      ]);

      const students = await db.orm.public.User.createAll(
        Array.from({ length: 15 }, (_, i) => {
          const letter = String.fromCharCode(65 + i);
          return {
            email: `student-${letter.toLowerCase()}@test.local`,
            givenName: "Student",
            institutionId: institution,
            name: `Student ${letter}`,
            role: "student" as const,
            slug: `student-${letter.toLowerCase()}`,
            status: "active" as const,
            surname: "Learner",
          };
        })
      );
      await db.orm.public.StudentProfile.createAll(
        students.map((student, i) => ({
          studentId: `S${String.fromCharCode(65 + i)}000000`,
          userId: student.id,
        }))
      );
      await db.orm.public.Enrollment.createAll(
        students.map((student, i) => ({
          programId: i % 2 === 0 ? programOne.id : programTwo.id,
          sectionId:
            i < 2 ? sections[0]!.id : sections[i % sections.length]!.id,
          slug: `enrollment-${String(i).padStart(2, "0")}`,
          status: "enrolled" as const,
          studentId: student.id,
          termId: term.id,
          yearLevel: i % 2 === 0 ? 3 : 4,
        }))
      );

      const coursePage1 = await run(
        listSectionCoursesPage({
          actor,
          page: 1,
          search: "",
          size: 10,
        })
      );
      const coursePage2 = await run(
        listSectionCoursesPage({
          actor,
          page: 2,
          search: "",
          size: 10,
        })
      );
      const courseSearch = await run(
        listSectionCoursesPage({
          actor,
          page: 1,
          search: "P2",
          size: 10,
        })
      );
      const firstSection = coursePage1.rows.find(
        (row) => row.sectionId === sections[0]!.slug
      );

      const enrollmentPage1 = await run(
        readOperationalListPage({
          actor,
          kind: "enrollments",
          page: 1,
          search: "",
          size: 10,
          term: term.slug,
        })
      );
      const enrollmentPage2 = await run(
        readOperationalListPage({
          actor,
          kind: "enrollments",
          page: 2,
          search: "",
          size: 10,
          term: term.slug,
        })
      );
      const enrollmentSearch = await run(
        readOperationalListPage({
          actor,
          kind: "enrollments",
          page: 1,
          search: "SG000000",
          size: 10,
          term: term.slug,
        })
      );
      const enrollmentYear = await run(
        readOperationalListPage({
          actor,
          kind: "enrollments",
          page: 1,
          search: "4",
          size: 10,
          term: term.slug,
        })
      );
      const enrollmentMissing = await run(
        readOperationalListPage({
          actor,
          kind: "enrollments",
          page: 1,
          search: "missing student",
          size: 10,
          term: term.slug,
        })
      );
      const fullRows = await run(
        readOperationalList({
          actor,
          kind: "enrollments",
          search: "",
          term: term.slug,
        })
      );

      const assignmentPage1 = await run(
        readOperationalListPage({
          actor,
          kind: "assignments",
          page: 1,
          search: "",
          size: 1,
          term: term.slug,
        })
      );
      const assignmentPage2 = await run(
        readOperationalListPage({
          actor,
          kind: "assignments",
          page: 2,
          search: "",
          size: 1,
          term: term.slug,
        })
      );
      const assignmentSearch = await run(
        readOperationalListPage({
          actor,
          kind: "assignments",
          page: 1,
          search: "P2",
          size: 10,
          term: term.slug,
        })
      );

      expect({
        courses: {
          page1: {
            page: coursePage1.page,
            pageCount: coursePage1.pageCount,
            rows: coursePage1.rows.length,
            total: coursePage1.total,
          },
          page2: {
            page: coursePage2.page,
            rows: coursePage2.rows.length,
          },
          search: {
            ids: courseSearch.rows.map((row) => row.id),
            total: courseSearch.total,
          },
          firstSectionStudents: firstSection?.studentCount,
        },
        enrollments: {
          page1: {
            page: enrollmentPage1.page,
            pageCount: enrollmentPage1.pageCount,
            rows: enrollmentPage1.rows.length,
            total: enrollmentPage1.total,
          },
          page2: {
            page: enrollmentPage2.page,
            rows: enrollmentPage2.rows.length,
          },
          search: {
            rows: enrollmentSearch.rows,
            total: enrollmentSearch.total,
          },
          yearTotal: enrollmentYear.total,
          missing: {
            rows: enrollmentMissing.rows.length,
            total: enrollmentMissing.total,
          },
          fullRows: fullRows.rows.length,
        },
        assignments: {
          page1: {
            page: assignmentPage1.page,
            pageCount: assignmentPage1.pageCount,
            rows: assignmentPage1.rows,
            total: assignmentPage1.total,
          },
          page2: {
            page: assignmentPage2.page,
            rows: assignmentPage2.rows,
          },
          search: {
            rows: assignmentSearch.rows,
            total: assignmentSearch.total,
          },
        },
      }).toStrictEqual({
        courses: {
          page1: { page: 1, pageCount: 2, rows: 10, total: 17 },
          page2: { page: 2, rows: 7 },
          search: { ids: ["program-course-two"], total: 1 },
          firstSectionStudents: 2,
        },
        enrollments: {
          page1: { page: 1, pageCount: 2, rows: 10, total: 15 },
          page2: { page: 2, rows: 5 },
          search: {
            rows: [["SG000000", "Student G", "Program 1", "3", "P13G"]],
            total: 1,
          },
          yearTotal: 7,
          missing: { rows: 0, total: 0 },
          fullRows: 15,
        },
        assignments: {
          page1: {
            page: 1,
            pageCount: 2,
            rows: [["P1", "Program 1", "List Adviser 0"]],
            total: 2,
          },
          page2: {
            page: 2,
            rows: [["P2", "Program 2", "List Adviser 1"]],
          },
          search: {
            rows: [["P2", "Program 2", "List Adviser 1"]],
            total: 1,
          },
        },
      });
    });
  });
});
