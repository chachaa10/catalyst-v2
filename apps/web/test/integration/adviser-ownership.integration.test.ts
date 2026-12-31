import {
  exportOperationalList,
  archiveSectionCourse,
  assignProgramAdviser,
  createSection,
  createSectionCourse,
  getSection,
  getSectionCourse,
  handoffProgramAdviser,
  listProgramAdvisers,
  listSectionCourses,
  restoreSectionCourse,
} from "@catalyst-v2/core/academics";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  deactivateAccount,
  reactivateAccount,
} from "@catalyst-v2/core/identity";
import {
  decideClearance,
  requestClearance,
} from "@catalyst-v2/core/placements";
import type { Database } from "@catalyst-v2/db";
import { Array as EffectArray, Effect } from "effect";
import { strFromU8, unzipSync } from "fflate";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const makeBase = async (db: Database) => {
  const { actor, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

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

  const nextTerm = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "2027-1",
    endDate: "2027-05-31",
    institutionId: institution,
    name: "2026-2027 Second Semester",
    semester: "second",
    slug: "2027-1",
    startDate: "2027-01-16",
    status: "upcoming",
  });

  const bsce = await db.orm.public.Program.create({
    abbreviation: "BSCE",
    institutionId: institution,
    name: "BS Civil Engineering",
    ojtStartYear: 3,
    requiredHoursDefault: 486,
    slug: "bsce",
    totalYearLevels: 4,
  });

  const bsit = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "bsit",
    totalYearLevels: 4,
  });

  const company = await db.orm.public.Company.create({
    address: "Cebu City",
    contactEmail: "hr@ownership.test",
    contactPhone: "032-123-4567",
    industry: "Engineering",
    institutionId: institution,
    registeredName: "Ownership Company",
    slug: "ownership-company",
    source: "employer_registered",
    status: "verified",
  });

  return {
    actor,
    bsce,
    bsit,
    company,
    institution,
    institutionId,
    nextTerm,
    term,
  };
};

const makeUser = async (
  db: Database,
  institution: bigint,
  input: {
    email: string;
    name: string;
    role: "adviser" | "student";
    slug: string;
  }
) =>
  await db.orm.public.User.create({
    email: input.email,
    givenName: input.name.split(" ")[0] ?? input.name,
    institutionId: institution,
    name: input.name,
    role: input.role,
    slug: input.slug,
    status: "active",
    surname: input.name.split(" ").at(-1) ?? input.name,
  });

const actorFor = (
  institutionId: string,
  user: { id: bigint; slug: string },
  role: Actor["role"]
) =>
  ({
    assignmentId: user.slug,
    role,
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(user.id),
  }) satisfies Actor;

const makeSection = async (
  db: Database,
  program: { id: bigint; ojtStartYear: number },
  letter: string,
  termId: bigint
) =>
  await db.orm.public.Section.create({
    generatedName: `SEC${program.ojtStartYear}${letter}`,
    programId: program.id,
    sectionIdentifier: letter,
    slug: `sec${program.id}-${letter.toLowerCase()}-${termId}`,
    termId,
    yearLevel: program.ojtStartYear,
  });

const makeEnrolledStudent = async (
  db: Database,
  _base: Awaited<ReturnType<typeof makeBase>>,
  section: { id: bigint; programId: bigint; termId: bigint; yearLevel: number },
  input: { studentCode: string; slug: string }
) => {
  const student = await makeUser(db, _base.institution, {
    email: `${input.slug}@test.local`,
    name: `Student ${input.slug}`,
    role: "student",
    slug: input.slug,
  });

  await db.orm.public.StudentProfile.create({
    studentId: input.studentCode,
    userId: student.id,
  });

  const enrollment = await db.orm.public.Enrollment.create({
    programId: section.programId,
    sectionId: section.id,
    slug: `enrollment-${input.slug}`,
    status: "enrolled",
    studentId: student.id,
    termId: section.termId,
    yearLevel: section.yearLevel,
  });

  return { enrollment, student };
};

const makeFile = async (db: Database, slug: string, uploaderId: bigint) =>
  await db.orm.public.File.create({
    mimeType: "application/pdf",
    originalFilename: `${slug}.pdf`,
    scanStatus: "clean",
    sizeBytes: 2048n,
    slug,
    storageKey: `test/${slug}.pdf`,
    uploadedById: uploaderId,
  });

const clearanceEvidence = async (
  db: Database,
  studentId: bigint,
  prefix: string
) => {
  const acceptance = await makeFile(db, `${prefix}-acceptance`, studentId);
  const memorandum = await makeFile(db, `${prefix}-moa`, studentId);
  const statement = await makeFile(db, `${prefix}-scr`, studentId);

  return [
    { documentId: acceptance.slug, kind: "company_acceptance" as const },
    { documentId: memorandum.slug, kind: "memorandum_of_agreement" as const },
    {
      documentId: statement.slug,
      kind: "statement_of_co_responsibility" as const,
    },
  ];
};

const outsideHost = {
  address: "9 Mabini Street, Cebu City",
  name: "Mabini Trading",
};

describe("program and term adviser ownership, handoff and continuity", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it.each(["enrollments", "assignments"] as const)(
    "exports only selected term %s across pages in both formats",
    async (kind) => {
      await withTestDatabase(async ({ db, run }) => {
        const base = await makeBase(db);

        const adviser = await makeUser(db, base.institution, {
          role: "adviser",
          name: "Ada Adviser",
          slug: "ada",
          email: "ada@example.test",
        });

        const programs = await db.orm.public.Program.createAll(
          EffectArray.range(1, 12).map((i) => ({
            slug: `prog${i}`,
            name: `Program ${i}`,
            abbreviation: `P${i}`,
            institutionId: base.institution,
            ojtStartYear: 3,
            requiredHoursDefault: 300,
            totalYearLevels: 4,
          }))
        );

        const student = await makeUser(db, base.institution, {
          role: "student",
          name: "Other student",
          slug: "other",
          email: "other@example.test",
        });

        await db.orm.public.AdviserAssignment.createAll(
          programs.map((p) => ({
            slug: `assign-${p.slug}`,
            programId: p.id,
            termId: p.slug === "prog12" ? base.nextTerm.id : base.term.id,
            adviserId: adviser.id,
            assignedById: BigInt(base.actor.userId),
          }))
        );
        await db.orm.public.User.createAll(
          programs.map((p) => ({
            slug: p.slug,
            email: `${p.slug}@example.test`,
            name: `Student ${p.slug}`,
            givenName: "Student",
            surname: p.slug,
            institutionId: base.institution,
            role: "student" as const,
            status: "active" as const,
          }))
        );

        const users = await db.orm.public.User.where((x) =>
          x.slug.like(`prog%`)
        ).all();

        await db.orm.public.Enrollment.createAll(
          programs.map((p) => ({
            slug: `enroll-${p.slug}`,
            programId: p.id,
            termId: p.slug === "prog12" ? base.nextTerm.id : base.term.id,
            studentId: users.find((u) => u.slug === p.slug)?.id ?? student.id,
            yearLevel: 3,
            status: "enrolled" as const,
          }))
        );

        const input = {
          actor: base.actor,
          kind,
          term: base.term.slug,
          search: "Program",
          columns: "hours,placementStatus,score,file",
          page: 2,
        };

        const denied = await run(
          outcomeOf(
            exportOperationalList({
              ...input,
              actor: actorFor(base.institutionId, adviser, "adviser"),
              format: "csv",
            })
          )
        );

        expect(denied.code).not.toBe("ok");

        const csv = strFromU8(
          await run(exportOperationalList({ ...input, format: "csv" }))
        );

        const workbook = await run(
          exportOperationalList({ ...input, format: "xlsx" })
        );

        const sheet = strFromU8(
          unzipSync(workbook)["xl/worksheets/sheet1.xml"] ?? new Uint8Array()
        );

        const filtered = strFromU8(
          await run(
            exportOperationalList({
              ...input,
              format: "csv",
              search: "program 11",
            })
          )
        );

        expect({
          filtered: filtered.trim().split("\r\n").length,
          csv: csv.trim().split("\r\n").length,
          workbook: sheet.match(/<row /gu)?.length,
        }).toStrictEqual({ filtered: 2, csv: 12, workbook: 12 });
        expect(csv + sheet).not.toMatch(
          /Program 12|hours|placement|score|file/iu
        );
        expect(
          [filtered, csv, sheet].every((text) => text.includes("Program 11"))
        ).toBeTruthy();
      });
    }
  );

  it("stores one active program and term owner, inherits new sections, denies overlapping and unrelated writes, and limits adviser reads", async () => {
    await withTestDatabase(
      async ({ db, run }) => {
        const base = await makeBase(db);

        const firstAdviser = await makeUser(db, base.institution, {
          email: "owner-one@test.local",
          name: "Ana Owner",
          role: "adviser",
          slug: "owner-one",
        });

        const secondAdviser = await makeUser(db, base.institution, {
          email: "owner-two@test.local",
          name: "Ben Owner",
          role: "adviser",
          slug: "owner-two",
        });

        const assignment = await run(
          assignProgramAdviser({
            actor: base.actor,
            adviserId: String(firstAdviser.id),
            programCode: "bsce",
            termCode: base.term.slug,
          })
        );

        const stored = await db.orm.public.AdviserAssignment.where({
          slug: assignment.id,
        }).first();

        expect({
          adviserId: String(stored?.adviserId),
          programId: stored?.programId?.toString(),
          sectionId: stored?.sectionId,
          status: stored?.status,
          termId: stored?.termId?.toString(),
        }).toStrictEqual({
          adviserId: String(firstAdviser.id),
          programId: base.bsce.id.toString(),
          sectionId: null,
          status: "active",
          termId: base.term.id.toString(),
        });

        const sectionA = await makeSection(db, base.bsce, "A", base.term.id);
        const sectionB = await makeSection(db, base.bsce, "B", base.term.id);

        const otherProgramSection = await makeSection(
          db,
          base.bsit,
          "A",
          base.term.id
        );

        const adviserActor = actorFor(
          base.institutionId,
          firstAdviser,
          "adviser"
        );

        const inheritedDetail = await run(
          getSection({ actor: adviserActor, id: sectionA.slug })
        );

        const createdSection = await run(
          createSection({
            actor: base.actor,
            programCode: "bsce",
            sectionLetter: "c",
            termCode: base.term.slug,
          })
        );

        const inheritedAfterAdd = await run(
          getSection({ actor: adviserActor, id: createdSection.id })
        );

        const assignmentCount = await db.orm.public.AdviserAssignment.aggregate(
          (a) => ({ total: a.count() })
        ).then((r) => r.total);

        const listed = await run(
          listSectionCourses({ actor: base.actor, search: "" })
        );

        expect({
          inheritedBefore: inheritedDetail?.courses.map(
            (course) => course.adviserId
          ),
          inheritedAfter: inheritedAfterAdd?.courses[0]?.adviserId,
          courseCount: inheritedAfterAdd?.courses.length,
          assignmentCount,
          listed: listed.map((row) => row.id),
        }).toStrictEqual({
          inheritedBefore: [String(firstAdviser.id)],
          inheritedAfter: String(firstAdviser.id),
          courseCount: 1,
          assignmentCount: 1,
          listed: [assignment.id],
        });

        const overlapping = await run(
          outcomeOf(
            assignProgramAdviser({
              actor: base.actor,
              adviserId: String(secondAdviser.id),
              programCode: "bsce",
              termCode: base.term.slug,
            })
          )
        );

        const competingSectionWrite = await run(
          outcomeOf(
            createSectionCourse({
              actor: base.actor,
              adviserId: String(secondAdviser.id),
              courseCode: "OJT",
              sectionId: sectionB.slug,
            })
          )
        );

        await run(
          assignProgramAdviser({
            actor: base.actor,
            adviserId: String(secondAdviser.id),
            programCode: "bsit",
            termCode: base.term.slug,
          })
        );

        await expect(
          db.execute(
            db.raw.sql`
              INSERT INTO "adviser_assignments" (
                "adviser_id", "assigned_by_id", "program_id", "section_id",
                "slug", "status", "term_id", "year_level"
              ) VALUES (
                ${firstAdviser.id}, ${BigInt(base.actor.userId)}, ${base.bsit.id}, NULL,
                ${`duplicate-owner-${firstAdviser.id}`}, 'active', ${base.term.id},
                ${base.bsit.ojtStartYear}
              )
            `
              .affectedCount()
              .build()
          )
        ).rejects.toThrow(/unique constraint/iu);

        const unrelatedRead = await run(
          outcomeOf(
            getSection({ actor: adviserActor, id: otherProgramSection.slug })
          )
        );

        const ownedRead = await run(
          outcomeOf(
            getSectionCourse({ actor: adviserActor, id: assignment.id })
          )
        );

        expect({
          overlapping: overlapping.code,
          competingSectionWrite: competingSectionWrite.code,
          unrelatedRead: unrelatedRead.code,
          ownedRead: ownedRead.code,
        }).toStrictEqual({
          overlapping: "CONFLICT",
          competingSectionWrite: "CONFLICT",
          unrelatedRead: "FORBIDDEN",
          ownedRead: "ok",
        });
      },
      { isolation: "truncate" }
    );
  });

  it("denies deployment while coverage is missing and allows recruitment and uploads without an assignment", async () => {
    await withTestDatabase(
      async ({ db, run }) => {
        const base = await makeBase(db);

        const adviser = await makeUser(db, base.institution, {
          email: "deploy-adviser@test.local",
          name: "Deploy Adviser",
          role: "adviser",
          slug: "deploy-adviser",
        });

        const section = await makeSection(db, base.bsce, "A", base.term.id);

        const { student } = await makeEnrolledStudent(db, base, section, {
          studentCode: "20260001",
          slug: "deploy-student",
        });

        const evidence = await clearanceEvidence(db, student.id, "deploy");

        const submitted = await run(
          requestClearance({
            actor: actorFor(base.institutionId, student, "student"),
            evidence,
            outsideHost,
          })
        );

        const placement = await db.orm.public.Placement.where({
          studentId: student.id,
        }).first();

        expect(placement?.adviserId).toBeNull();

        const blocked = await run(
          outcomeOf(
            decideClearance({
              actor: actorFor(base.institutionId, adviser, "adviser"),
              clearanceId: submitted.id,
              decision: "clear",
              endsAt: "2026-12-01",
              expectedRevision: 1,
              startsAt: "2026-09-01",
              supervisorName: "Dana Supervisor",
            })
          )
        );

        expect(blocked.code).not.toBe("ok");

        await run(
          assignProgramAdviser({
            actor: base.actor,
            adviserId: String(adviser.id),
            programCode: "bsce",
            termCode: base.term.slug,
          })
        );

        const sectionB = await makeSection(db, base.bsce, "B", base.term.id);

        const { student: coveredStudent } = await makeEnrolledStudent(
          db,
          base,
          sectionB,
          { studentCode: "20260099", slug: "deploy-covered-student" }
        );

        const covered = await run(
          requestClearance({
            actor: actorFor(base.institutionId, coveredStudent, "student"),
            evidence: await clearanceEvidence(
              db,
              coveredStudent.id,
              "deploy-covered"
            ),
            outsideHost,
          })
        );

        expect(covered.id).toBeTruthy();

        const assignedPlacement = await db.orm.public.Placement.where({
          studentId: coveredStudent.id,
        }).first();

        expect(String(assignedPlacement?.adviserId)).toBe(String(adviser.id));
      },
      { isolation: "truncate" }
    );
  });

  it("hands off unfinished internal and external placements without changing completed records", async () => {
    await withTestDatabase(
      async ({ db, run }) => {
        const base = await makeBase(db);

        const formerAdviser = await makeUser(db, base.institution, {
          email: "former@test.local",
          name: "Former Adviser",
          role: "adviser",
          slug: "former-adviser",
        });

        const nextAdviser = await makeUser(db, base.institution, {
          email: "next@test.local",
          name: "Next Adviser",
          role: "adviser",
          slug: "next-adviser",
        });

        const original = await run(
          assignProgramAdviser({
            actor: base.actor,
            adviserId: String(formerAdviser.id),
            programCode: "bsce",
            termCode: base.term.slug,
          })
        );

        const section = await makeSection(db, base.bsce, "A", base.term.id);

        const { student } = await makeEnrolledStudent(db, base, section, {
          studentCode: "20260002",
          slug: "handoff-student",
        });

        const externalClearance = await run(
          requestClearance({
            actor: actorFor(base.institutionId, student, "student"),
            evidence: await clearanceEvidence(db, student.id, "handoff"),
            outsideHost,
          })
        );

        const externalPlacement = await db.orm.public.Placement.where({
          source: "external",
          studentId: student.id,
        }).firstOrThrow();

        const internalSection = await makeSection(
          db,
          base.bsce,
          "B",
          base.term.id
        );

        const internal = await makeEnrolledStudent(db, base, internalSection, {
          studentCode: "20260005",
          slug: "handoff-internal",
        });

        const internalPlacement = await db.orm.public.Placement.create({
          adviserId: formerAdviser.id,
          companyId: base.company.id,
          enrollmentId: internal.enrollment.id,
          positionTitle: "OJT Intern",
          programId: base.bsce.id,
          requiredHoursSnapshot: base.bsce.requiredHoursDefault,
          sectionId: internalSection.id,
          slug: "handoff-internal-placement",
          source: "internal",
          status: "pending_requirements",
          studentId: internal.student.id,
        });

        const internalRequirement = await db.orm.public.Requirement.create({
          createdById: internal.student.id,
          name: "Clearance folder",
          scopeProgramId: base.bsce.id,
          scopeSectionId: internalSection.id,
          scopeTermId: base.term.id,
          slug: "clearance-folder-handoff-internal",
          stage: "pre_deployment",
        });

        const internalClearance = await db.orm.public.DocumentSubmission.create(
          {
            placementId: internalPlacement.id,
            requirementId: internalRequirement.id,
            slug: "handoff-internal-clearance",
            status: "submitted",
            studentId: internal.student.id,
          }
        );

        const acceptance = await makeFile(
          db,
          "handoff-internal-acceptance",
          internal.student.id
        );

        await db.orm.public.DocumentSubmissionVersion.create({
          fileId: acceptance.id,
          slug: "handoff-internal-clearance-v1",
          submissionId: internalClearance.id,
          submissionNotes: "kind=company_acceptance&revision=1",
          uploadedById: internal.student.id,
          versionNo: 1,
        });

        const closedSection = await makeSection(
          db,
          base.bsce,
          "C",
          base.term.id
        );

        const closed = await makeEnrolledStudent(db, base, closedSection, {
          studentCode: "20260006",
          slug: "handoff-completed",
        });

        const closedClearance = await run(
          requestClearance({
            actor: actorFor(base.institutionId, closed.student, "student"),
            evidence: await clearanceEvidence(
              db,
              closed.student.id,
              "handoff-completed"
            ),
            outsideHost,
          })
        );

        const formerActor = actorFor(
          base.institutionId,
          formerAdviser,
          "adviser"
        );

        const incomingActor = actorFor(
          base.institutionId,
          nextAdviser,
          "adviser"
        );

        const clear = {
          decision: "clear" as const,
          endsAt: "2026-12-01",
          expectedRevision: 1,
          startsAt: "2026-09-01",
          supervisorName: "Dana Supervisor",
        };

        await run(
          decideClearance({
            ...clear,
            actor: formerActor,
            clearanceId: closedClearance.id,
          })
        );

        const closedPlacement = await db.orm.public.Placement.where({
          studentId: closed.student.id,
        }).firstOrThrow();

        await db.orm.public.Placement.where({
          id: closedPlacement.id,
        }).updateFirst({
          carryOverMinutes: 120,
          completedAt: new Date("2026-12-02T12:00:00Z"),
          officialCompletionDate: "2026-12-02",
          status: "completed",
        });

        const readCompletedRecord = async () =>
          await db.orm.public.Placement.where({ id: closedPlacement.id })
            .include("documentSubmissions", (submission) =>
              submission
                .orderBy((x) => x.id.asc())
                .include("documentSubmissionVersions", (version) =>
                  version.orderBy((x) => x.id.asc()).include("file")
                )
            )
            .firstOrThrow();

        const completedBefore = await readCompletedRecord();
        const [approvedClearance] = completedBefore.documentSubmissions;

        const missingReason = await run(
          outcomeOf(
            handoffProgramAdviser({
              actor: base.actor,
              adviserId: String(nextAdviser.id),
              id: original.id,
              reason: "  ",
            })
          )
        );

        const handoff = await run(
          handoffProgramAdviser({
            actor: base.actor,
            adviserId: String(nextAdviser.id),
            id: original.id,
            reason: "Adviser reassigned for faculty leave.",
          })
        );

        const storedOld = await db.orm.public.AdviserAssignment.where({
          slug: original.id,
        }).first();

        const storedNew = await db.orm.public.AdviserAssignment.where({
          slug: handoff.id,
        }).first();

        const unfinishedAfter = await db.orm.public.Placement.where((x) =>
          x.id.in([externalPlacement.id, internalPlacement.id])
        )
          .select("adviserId", "source")
          .orderBy((x) => x.id.asc())
          .all();

        expect({
          completedAdviser: completedBefore.adviserId,
          completedApproval: {
            hasApprovedVersion:
              (approvedClearance?.approvedVersionId ?? 0n) > 0n,
            reviewedById: approvedClearance?.reviewedById,
            status: approvedClearance?.status,
          },
          missingReason: missingReason.code,
          newAssignment: {
            adviserId: storedNew?.adviserId,
            sectionId: storedNew?.sectionId,
            status: storedNew?.status,
          },
          oldAssignmentStatus: storedOld?.status,
          unfinishedAdvisersBefore: [
            externalPlacement.adviserId,
            internalPlacement.adviserId,
          ],
          unfinishedAfter,
        }).toStrictEqual({
          completedAdviser: formerAdviser.id,
          completedApproval: {
            hasApprovedVersion: true,
            reviewedById: formerAdviser.id,
            status: "approved",
          },
          missingReason: "VALIDATION",
          newAssignment: {
            adviserId: nextAdviser.id,
            sectionId: null,
            status: "active",
          },
          oldAssignmentStatus: "superseded",
          unfinishedAdvisersBefore: [formerAdviser.id, formerAdviser.id],
          unfinishedAfter: [
            { adviserId: nextAdviser.id, source: "external" },
            { adviserId: nextAdviser.id, source: "internal" },
          ],
        });

        await expect(readCompletedRecord()).resolves.toStrictEqual(
          completedBefore
        );

        const notices = await db.orm.public.Notification.where({
          subjectSlug: handoff.id,
          subjectType: "adviser_assignment",
        }).all();

        const handoffAudit = await db.orm.public.AuditLog.where({
          action: "program_adviser.handoff",
          entitySlug: handoff.id,
        }).first();

        const transferAudits = await db.orm.public.AuditLog.where({
          action: "placement.adviser_transferred",
        }).all();

        expect({
          handoffAudit: handoffAudit?.newValues,
          noticeCount: notices.length,
          recipients: new Set(notices.map((notice) => notice.recipientId)),
          transferAuditCount: transferAudits.length,
          transferAuditTargets: new Set(
            transferAudits.map((event) => event.entitySlug)
          ),
        }).toStrictEqual({
          handoffAudit: {
            fromAdviserId: String(formerAdviser.id),
            outcome: "done",
            previousAssignmentId: original.id,
            programCode: base.bsce.slug,
            termCode: base.term.slug,
            toAdviserId: String(nextAdviser.id),
            transferredPlacements: 2,
          },
          noticeCount: 4,
          recipients: new Set([
            formerAdviser.id,
            nextAdviser.id,
            student.id,
            internal.student.id,
          ]),
          transferAuditCount: 2,
          transferAuditTargets: new Set([
            externalPlacement.slug,
            internalPlacement.slug,
          ]),
        });

        const unfinishedClearanceIds = [
          externalClearance.id,
          internalClearance.slug,
        ];

        const formerDecisions = await run(
          Effect.forEach((clearanceId: string) =>
            outcomeOf(
              decideClearance({ ...clear, actor: formerActor, clearanceId })
            )
          )([...unfinishedClearanceIds, closedClearance.id])
        );

        const incomingDecisions = await run(
          Effect.forEach((clearanceId: string) =>
            decideClearance({ ...clear, actor: incomingActor, clearanceId })
          )(unfinishedClearanceIds)
        );

        const incomingClosedDecision = await run(
          outcomeOf(
            decideClearance({
              ...clear,
              actor: incomingActor,
              clearanceId: closedClearance.id,
            })
          )
        );

        expect({
          formerCodes: formerDecisions.map((decision) => decision.code),
          incomingClosedCode: incomingClosedDecision.code,
          incomingDecidedIds: incomingDecisions.map((decision) => decision.id),
        }).toStrictEqual({
          formerCodes: ["NOT_FOUND", "NOT_FOUND", "CONFLICT"],
          incomingClosedCode: "NOT_FOUND",
          incomingDecidedIds: unfinishedClearanceIds,
        });
      },
      { isolation: "truncate" }
    );
  });

  it("blocks adviser deactivation while ownership or unfinished placements remain and reactivation does not restore previous programs", async () => {
    await withTestDatabase(
      async ({ db, run }) => {
        const base = await makeBase(db);

        const owner = await makeUser(db, base.institution, {
          email: "blocked-owner@test.local",
          name: "Blocked Owner",
          role: "adviser",
          slug: "blocked-owner",
        });

        const replacement = await makeUser(db, base.institution, {
          email: "replacement@test.local",
          name: "Replacement Owner",
          role: "adviser",
          slug: "replacement-owner",
        });

        const assignment = await run(
          assignProgramAdviser({
            actor: base.actor,
            adviserId: String(owner.id),
            programCode: "bsce",
            termCode: base.term.slug,
          })
        );

        const blockedWhileOwner = await run(
          outcomeOf(
            deactivateAccount({
              actor: base.actor,
              reason: "End of contract for this adviser.",
              userId: String(owner.id),
            })
          )
        );

        expect(blockedWhileOwner.code).toBe("CONFLICT");

        const handoff = await run(
          handoffProgramAdviser({
            actor: base.actor,
            adviserId: String(replacement.id),
            id: assignment.id,
            reason: "Handoff before deactivation.",
          })
        );

        expect(handoff.id).toBeTruthy();

        const section = await makeSection(db, base.bsce, "A", base.term.id);

        const { student } = await makeEnrolledStudent(db, base, section, {
          studentCode: "20260003",
          slug: "continuing-student",
        });

        await run(
          requestClearance({
            actor: actorFor(base.institutionId, student, "student"),
            evidence: await clearanceEvidence(db, student.id, "continuing"),
            outsideHost,
          })
        );

        await db.orm.public.Placement.where({
          studentId: student.id,
        }).updateAndCount({ adviserId: owner.id });

        const blockedWhilePlacement = await run(
          outcomeOf(
            deactivateAccount({
              actor: base.actor,
              reason: "End of contract for this adviser.",
              userId: String(owner.id),
            })
          )
        );

        expect(blockedWhilePlacement.code).toBe("CONFLICT");

        await db.orm.public.Placement.where({
          studentId: student.id,
        }).updateAndCount({ adviserId: replacement.id });

        const deactivated = await run(
          deactivateAccount({
            actor: base.actor,
            reason: "End of contract for this adviser.",
            userId: String(owner.id),
          })
        );

        expect(deactivated.active).toBeFalsy();

        await run(
          reactivateAccount({ actor: base.actor, userId: String(owner.id) })
        );

        const activeAfterReactivation = await run(
          listProgramAdvisers({ actor: base.actor })
        );

        expect(
          activeAfterReactivation.filter(
            (row) => row.adviserId === String(owner.id)
          )
        ).toStrictEqual([]);
      },
      { isolation: "truncate" }
    );
  });

  it("preserves original adviser, section, locked target, decisions, signed evidence and credit across term closure and rollover", async () => {
    await withTestDatabase(
      async ({ db, run }) => {
        const base = await makeBase(db);

        const owner = await makeUser(db, base.institution, {
          email: "continuity-owner@test.local",
          name: "Continuity Owner",
          role: "adviser",
          slug: "continuity-owner",
        });

        const nextTermOwner = await makeUser(db, base.institution, {
          email: "rollover-owner@test.local",
          name: "Rollover Owner",
          role: "adviser",
          slug: "rollover-owner",
        });

        await run(
          assignProgramAdviser({
            actor: base.actor,
            adviserId: String(owner.id),
            programCode: "bsce",
            termCode: base.term.slug,
          })
        );

        const section = await makeSection(db, base.bsce, "A", base.term.id);

        const { student, enrollment } = await makeEnrolledStudent(
          db,
          base,
          section,
          { studentCode: "20260004", slug: "rollover-student" }
        );

        const submitted = await run(
          requestClearance({
            actor: actorFor(base.institutionId, student, "student"),
            evidence: await clearanceEvidence(db, student.id, "rollover"),
            outsideHost,
          })
        );

        const cleared = await run(
          decideClearance({
            actor: actorFor(base.institutionId, owner, "adviser"),
            clearanceId: submitted.id,
            decision: "clear",
            endsAt: "2026-12-01",
            expectedRevision: 1,
            startsAt: "2026-09-01",
            supervisorName: "Dana Supervisor",
          })
        );

        expect(cleared.id).toBeTruthy();

        const placementBefore = await db.orm.public.Placement.where({
          studentId: student.id,
        }).first();

        await db.orm.public.AcademicTerm.where({
          id: base.term.id,
        }).updateFirst({
          status: "closed",
        });

        await run(
          assignProgramAdviser({
            actor: base.actor,
            adviserId: String(nextTermOwner.id),
            programCode: "bsce",
            termCode: base.nextTerm.slug,
          })
        );

        await db.orm.public.Enrollment.create({
          programId: base.bsce.id,
          sectionId: section.id,
          slug: "enrollment-rollover-student-next",
          status: "enrolled",
          studentId: student.id,
          termId: base.nextTerm.id,
          yearLevel: enrollment.yearLevel,
        });

        const placementAfter =
          placementBefore === null
            ? null
            : await db.orm.public.Placement.where({
                id: placementBefore.id,
              }).first();

        expect({
          adviserId: String(placementAfter?.adviserId),
          requiredHoursSnapshot: placementAfter?.requiredHoursSnapshot,
          sectionId: placementAfter?.sectionId?.toString(),
          status: placementAfter?.status,
        }).toStrictEqual({
          adviserId: String(owner.id),
          requiredHoursSnapshot: base.bsce.requiredHoursDefault,
          sectionId: section.id.toString(),
          status: "active",
        });

        const submissions =
          placementAfter === null
            ? []
            : await db.orm.public.DocumentSubmission.where({
                placementId: placementAfter.id,
              }).all();

        expect(
          submissions.some((row) => row.approvedVersionId !== null)
        ).toBeTruthy();
      },
      { isolation: "truncate" }
    );
  });

  it("keeps archived program ownership restorable only when no active owner exists", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await makeBase(db);

      const owner = await makeUser(db, base.institution, {
        email: "archive-owner@test.local",
        name: "Archive Owner",
        role: "adviser",
        slug: "archive-owner",
      });

      const replacement = await makeUser(db, base.institution, {
        email: "archive-replacement@test.local",
        name: "Archive Replacement",
        role: "adviser",
        slug: "archive-replacement",
      });

      const assignment = await run(
        assignProgramAdviser({
          actor: base.actor,
          adviserId: String(owner.id),
          programCode: "bsce",
          termCode: base.term.slug,
        })
      );

      const archived = await run(
        archiveSectionCourse({
          actor: base.actor,
          id: assignment.id,
          reason: "Coverage closed.",
        })
      );

      expect(archived.archivedAt).toBeInstanceOf(Date);

      const next = await run(
        assignProgramAdviser({
          actor: base.actor,
          adviserId: String(replacement.id),
          programCode: "bsce",
          termCode: base.term.slug,
        })
      );

      const blockedRestore = await run(
        outcomeOf(
          restoreSectionCourse({
            actor: base.actor,
            id: archived.id,
            reason: "Trying to restore.",
          })
        )
      );

      expect(blockedRestore.code).toBe("CONFLICT");

      await run(
        archiveSectionCourse({
          actor: base.actor,
          id: next.id,
          reason: "Coverage closed again.",
        })
      );

      const restored = await run(
        restoreSectionCourse({
          actor: base.actor,
          id: archived.id,
          reason: "Coverage reopened.",
        })
      );

      expect(restored.adviserId).toBe(String(owner.id));

      const listed = await run(listProgramAdvisers({ actor: base.actor }));
      expect(listed.map((row) => row.id)).toStrictEqual([archived.id]);

      const course = await run(
        getSectionCourse({ actor: base.actor, id: archived.id })
      );

      expect(course?.programCode).toBe("bsce");
    });
  });
});
