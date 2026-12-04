import { RoleScope, UserRole, UserState } from "@catalyst-v2/db/generated";
import {
  applyToPosting,
  reviewApplication,
  scheduleInterview,
  withdrawApplication,
} from "@core/modules/applications/applications.public";
import { archiveOldAuditRows } from "@core/modules/audit/audit.public";
import {
  assignRole,
  getActorGrants,
  roles,
} from "@core/modules/identity/identity.public";
import { loadOjtAggregate } from "@core/modules/reporting/reporting.public";
import {
  getStudent,
  listStudentOptions,
  listStudents,
  requestDataSubject,
} from "@core/modules/students/students.public";
import { seedApplication } from "@core/test/harness/application.fixture";
import { withTestDatabase } from "@core/test/harness/database";
import { seedMinimum } from "@core/test/harness/minimum.fixture";
import { createActor } from "@core/test/harness/recruitment.fixture";
import {
  seedLivePlacement as seedStudentLivePlacement,
  seedProgram,
  seedSectionCourse,
  seedStudent,
  studentId,
} from "@core/test/harness/students.fixture";
import { seedLivePlacement } from "@core/test/harness/workflow.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const outcomeOf = Effect.fn("test.outcomeOf")(function* outcomeOf<
  A,
  E extends { code: string; message: string },
  R,
>(effect: Effect.Effect<A, E, R>) {
  return yield* effect.pipe(
    Effect.match({
      onFailure: (error) => ({ code: error.code, message: error.message }),
      onSuccess: () => ({ code: "ok", message: "" }),
    })
  );
});

const later = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

const grantKeys = (rows: { action: string; resource: string }[]) =>
  rows.map((row) => `${row.resource}:${row.action}`);

const apply = (seed: Awaited<ReturnType<typeof seedApplication>>) =>
  applyToPosting({
    actor: seed.student,
    consent: true,
    endorsementDocumentId: seed.endorsementDocumentId,
    postingId: seed.postingId,
    resumeDocumentId: seed.resumeDocumentId,
  });

describe("student roster reads", () => {
  it("lists the active student records for the admin", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const nina = await seedStudent(db, seed, {
        firstName: "Nina",
        surname: "Santos",
      });

      const bo = await seedStudent(db, seed, { firstName: "Bo" });

      const rows = await run(listStudents({ actor: seed.adminActor }));

      const ids = rows.map((row) => row.studentId).toSorted();
      expect(ids).toStrictEqual([nina.studentId, bo.studentId].toSorted());
      expect(rows.find((row) => row.id === nina.id)).toMatchObject({
        accountState: "none",
        name: "Nina Santos",
        placementState: "none",
        programCode: "BSCE",
        sectionCode: "Not assigned",
        studentId: nina.studentId,
        userId: null,
        yearLevel: 3,
      });
    });
  });

  it("reads one student record and writes the sensitive read row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const student = await seedStudent(db, seed, {
        firstName: "Nina",
        surname: "Santos",
      });

      const detail = await run(
        getStudent({ actor: seed.adminActor, id: student.id })
      );

      expect(detail).toMatchObject({
        extensionName: "",
        firstName: "Nina",
        middleName: "",
        programId: seed.programId,
        studentId: student.studentId,
        surname: "Santos",
      });

      const audits = await db.auditEvent.findMany({
        where: { action: "student_record.read", targetId: student.id },
      });

      expect(audits).toHaveLength(1);
      expect(audits[0]?.outcome).toBe("done");
      expect(audits[0]?.actorRole).toBe("admin");

      const missing = await run(
        outcomeOf(getStudent({ actor: seed.adminActor, id: "no-such-student" }))
      );

      expect(missing).toStrictEqual({
        code: "NOT_FOUND",
        message: "Student not found.",
      });
    });
  });

  it("holds the narrow program and section course options", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const options = await run(listStudentOptions({ actor: seed.adminActor }));

      const program = options.programs.find((row) => row.id === seed.programId);

      const sectionCourse = options.sectionCourses.find(
        (row) => row.id === seed.sectionCourseId
      );

      expect(options.institutionId).toBe(seed.institutionId);
      expect(program).toStrictEqual({
        code: "BSCE",
        id: seed.programId,
        name: "BS Civil Engineering",
        ojtStartYear: 3,
      });
      expect(sectionCourse).toStrictEqual({
        courseCode: "OJT",
        id: seed.sectionCourseId,
        programId: seed.programId,
        sectionCode: "BSCE3A",
        termId: seed.termId,
        yearLevel: 3,
      });
      expect(Object.keys(program ?? {}).toSorted()).toStrictEqual([
        "code",
        "id",
        "name",
        "ojtStartYear",
      ]);
      expect(Object.keys(sectionCourse ?? {}).toSorted()).toStrictEqual([
        "courseCode",
        "id",
        "programId",
        "sectionCode",
        "termId",
        "yearLevel",
      ]);
    });
  });

  it("the adviser roster read", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const placed = await seedStudent(db, seed, { firstName: "Placed" });
      const other = await seedStudent(db, seed, { firstName: "Other" });

      await seedStudentLivePlacement(db, seed, placed.id);

      const rows = await run(listStudents({ actor: seed.adviserActor }));

      expect(rows.map((row) => row.studentId)).toStrictEqual([
        placed.studentId,
      ]);
      expect(rows.map((row) => row.studentId)).not.toContain(other.studentId);
    });
  });

  it("reads the own student record and refuses another student record", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const account = await createActor(db, {
        name: "Sam Student",
        role: UserRole.STUDENT,
        scopeId: seed.programId,
        scopeType: RoleScope.PROGRAM,
      });

      const own = await db.studentProfile.create({
        data: {
          firstName: "Sam",
          lastName: "Student",
          programId: seed.programId,
          studentId: studentId(),
          userId: account.userId,
          yearLevel: 3,
        },
        select: { id: true },
      });

      const other = await seedStudent(db, seed, { firstName: "Other" });

      const detail = await run(getStudent({ actor: account, id: own.id }));

      expect(detail.studentId).not.toBe(other.studentId);
      expect(detail.userId).toBe(account.userId);

      const foreign = await run(
        outcomeOf(getStudent({ actor: account, id: other.id }))
      );

      expect(foreign).toStrictEqual({
        code: "NOT_FOUND",
        message: "Student not found.",
      });
    });
  });
});

describe("student data subject request", () => {
  it("records the request of the signed-in student with one audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const account = await createActor(db, {
        name: "Sam Student",
        role: UserRole.STUDENT,
        scopeId: seed.programId,
        scopeType: RoleScope.PROGRAM,
      });

      const profile = await db.studentProfile.create({
        data: {
          firstName: "Sam",
          lastName: "Student",
          programId: seed.programId,
          studentId: studentId(),
          userId: account.userId,
          yearLevel: 3,
        },
        select: { id: true },
      });

      const row = await run(
        requestDataSubject({
          actor: account,
          details: "Send me a copy of the record that the school holds.",
          type: "access",
        })
      );

      expect(row).toMatchObject({
        actionTaken: null,
        decision: null,
        details: "Send me a copy of the record that the school holds.",
        status: "submitted",
        type: "access",
      });

      const stored = await db.dataSubjectRequest.findUniqueOrThrow({
        where: { id: row.id },
      });

      expect(stored.profileId).toBe(profile.id);

      const audits = await db.auditEvent.findMany({
        where: { action: "data_request.create", targetId: row.id },
      });

      expect(audits).toHaveLength(1);
      expect(audits[0]?.actorRole).toBe("student");
    });
  });

  it("refuses short details and keeps no row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const account = await createActor(db, {
        name: "Sam Student",
        role: UserRole.STUDENT,
        scopeId: seed.programId,
        scopeType: RoleScope.PROGRAM,
      });

      await db.studentProfile.create({
        data: {
          firstName: "Sam",
          lastName: "Student",
          programId: seed.programId,
          studentId: studentId(),
          userId: account.userId,
          yearLevel: 3,
        },
      });

      const outcome = await run(
        outcomeOf(
          requestDataSubject({
            actor: account,
            details: "Short",
            type: "access",
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "VALIDATION",
        message: "Enter the details. Use 10 characters or more.",
      });
      await expect(db.dataSubjectRequest.count()).resolves.toBe(0);
    });
  });
});

describe("role assignment and grants", () => {
  it("assigns the role with the chosen scope and one audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const targetId = "user-new-auditor";
      await db.user.create({
        data: {
          email: "ana.auditor@test.local",
          emailVerified: true,
          id: targetId,
          name: "Ana Auditor",
          state: UserState.active,
        },
      });

      const created = await run(
        assignRole({
          actor: seed.adminActor,
          role: "auditor",
          scopeId: seed.programId,
          scopeType: "program",
          userId: targetId,
        })
      );

      expect(created).toMatchObject({
        grantedBy: seed.adminActor.userId,
        revokedAt: null,
        role: "auditor",
        scopeId: seed.programId,
        scopeType: "program",
        userId: targetId,
      });

      const stored = await db.userRoleAssignment.findUniqueOrThrow({
        where: { id: created.id },
      });

      expect(stored.role).toBe("AUDITOR");
      expect(stored.scopeType).toBe("PROGRAM");

      const audits = await db.auditEvent.findMany({
        where: {
          action: "identity.role.assign",
          targetId,
        },
      });

      expect(audits).toHaveLength(1);
      expect(audits[0]?.actorRole).toBe("admin");
    });
  });

  it("refuses a scope that the role does not take and a caller that is not the admin", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const target = await createActor(db, {
        name: "Sam Student",
        role: UserRole.STUDENT,
        scopeId: seed.programId,
        scopeType: RoleScope.PROGRAM,
      });

      const count = await db.userRoleAssignment.count();

      const wrongScope = await run(
        outcomeOf(
          assignRole({
            actor: seed.adminActor,
            role: "adviser",
            scopeId: seed.sectionId,
            scopeType: "section",
            userId: target.userId,
          })
        )
      );

      const notAdmin = await run(
        outcomeOf(
          assignRole({
            actor: seed.adviserActor,
            role: "auditor",
            scopeId: seed.institutionId,
            scopeType: "institution",
            userId: target.userId,
          })
        )
      );

      expect(wrongScope).toStrictEqual({
        code: "VALIDATION",
        message: "adviser cannot use section scope.",
      });
      expect(notAdmin).toStrictEqual({
        code: "FORBIDDEN",
        message: "Only an admin can assign roles.",
      });
      await expect(db.userRoleAssignment.count()).resolves.toBe(count);
    });
  });

  it("returns the grant set and refuses a role without the student grant", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const auditorGrants = await run(
        getActorGrants({ actor: seed.auditorActor })
      );

      const adminGrants = await run(getActorGrants({ actor: seed.adminActor }));

      expect({
        adminStudentGrant: grantKeys(adminGrants).includes("student:read"),
        auditorAllowed: auditorGrants.every((row) => row.allowed),
        auditorCompanyGrant: grantKeys(auditorGrants).includes("company:read"),
        auditorRole: roles.includes(seed.auditorActor.role),
        auditorStudentGrant: grantKeys(auditorGrants).includes("student:read"),
      }).toStrictEqual({
        adminStudentGrant: true,
        auditorAllowed: true,
        auditorCompanyGrant: true,
        auditorRole: true,
        auditorStudentGrant: false,
      });

      const refusal = await run(
        outcomeOf(listStudents({ actor: seed.auditorActor }))
      );

      expect(refusal).toStrictEqual({
        code: "FORBIDDEN",
        message: "You do not have permission for this action.",
      });

      const denial = await db.auditEvent.findFirstOrThrow({
        where: { action: "student.read", outcome: "denied" },
      });

      expect({
        actorRole: denial.actorRole,
        targetType: denial.targetType,
      }).toStrictEqual({ actorRole: "auditor", targetType: "student" });
    });
  });
});

describe("OJT aggregate", () => {
  it("counts the placements for the admin and respects the filters", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 48_600 });

      const secondProgramId = await seedProgram(db, seed, {
        code: "BSEE",
        ojtStartYear: 4,
      });

      const secondTermId = "term-second";
      await db.term.create({
        data: {
          code: "T-SECOND",
          endsAt: new Date("2027-05-31T00:00:00.000Z"),
          id: secondTermId,
          institutionId: seed.institutionId,
          name: "Second Semester",
          startsAt: new Date("2027-01-04T00:00:00.000Z"),

          state: "planned",
        },
      });

      const secondSectionCourseId = await seedSectionCourse(db, seed, {
        programId: secondProgramId,
        sectionCode: "BSEE4A",
        termId: secondTermId,
        yearLevel: 4,
      });

      const otherProfile = await db.studentProfile.create({
        data: {
          firstName: "Other",
          lastName: "Student",
          programId: secondProgramId,
          studentId: studentId(),
          yearLevel: 4,
        },
        select: { id: true },
      });

      const otherApplication = await db.application.create({
        data: {
          consentAt: new Date("2027-01-02T00:00:00.000Z"),
          endorsementDocumentId: seed.endorsementDocumentId,
          postingId: seed.postingId,
          profileId: otherProfile.id,
          resumeDocumentId: seed.resumeDocumentId,
          status: "accepted",
        },
        select: { id: true },
      });

      await db.placement.create({
        data: {
          adviserId: seed.adviserActor.userId,
          applicationId: otherApplication.id,
          companyId: seed.companyId,
          companyName: "Dela Cruz Trading",
          courseHours: 300,
          endsAt: new Date("2027-04-30T00:00:00.000Z"),
          profileId: otherProfile.id,
          programId: secondProgramId,
          sectionCourseCode: "BSEE4A",
          sectionCourseId: secondSectionCourseId,
          startsAt: new Date("2027-01-05T00:00:00.000Z"),
          status: "completed",
          studentName: "Other Student",
          supervisorName: "Robin Supervisor",
          termId: secondTermId,
        },
      });

      const all = await run(
        loadOjtAggregate({ action: "read", actor: seed.adminActor })
      );

      const inProgram = await run(
        loadOjtAggregate({
          action: "read",
          actor: seed.adminActor,
          filter: { programId: secondProgramId },
        })
      );

      const inTerm = await run(
        loadOjtAggregate({
          action: "read",
          actor: seed.adminActor,
          filter: { termId: seed.termId },
        })
      );

      const completed = await run(
        loadOjtAggregate({
          action: "read",
          actor: seed.adminActor,
          filter: { status: "completed" },
        })
      );

      const active = await run(
        loadOjtAggregate({
          action: "read",
          actor: seed.adminActor,
          filter: { status: "active" },
        })
      );

      expect({
        byProgram: all.byProgram.map((row) => [
          row.programCode,
          row.placements,
        ]),
        byTerm: all.byTerm.map((row) => row.termId).toSorted(),
        firstTarget: all.byProgram.find(
          (row) => row.programId === seed.programId
        )?.targetMinutes,
        secondTarget: all.byProgram.find(
          (row) => row.programId === secondProgramId
        )?.targetMinutes,
        totals: all.totals,
      }).toStrictEqual({
        byProgram: [
          ["BSCE", 1],
          ["BSEE", 1],
        ],
        byTerm: [seed.termId, secondTermId].toSorted(),
        firstTarget: 48_600,
        secondTarget: null,
        totals: {
          active: 1,
          completed: 1,
          ended: 0,
          placements: 2,
          recordedMinutes: 0,
        },
      });

      expect({
        byProgram: inProgram.byProgram.map((row) => row.programId),
        totals: inProgram.totals,
      }).toStrictEqual({
        byProgram: [secondProgramId],
        totals: {
          active: 0,
          completed: 1,
          ended: 0,
          placements: 1,
          recordedMinutes: 0,
        },
      });

      expect({
        byTerm: inTerm.byTerm.map((row) => row.termId),
        totals: inTerm.totals,
      }).toStrictEqual({
        byTerm: [seed.termId],
        totals: {
          active: 1,
          completed: 0,
          ended: 0,
          placements: 1,
          recordedMinutes: 0,
        },
      });

      expect({
        active: active.totals,
        completed: completed.totals,
      }).toStrictEqual({
        active: inTerm.totals,
        completed: inProgram.totals,
      });
    });
  });

  it("keeps the adviser out of the school totals", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);

      const outcome = await run(
        outcomeOf(
          loadOjtAggregate({ action: "read", actor: seed.adviserActor })
        )
      );

      expect(outcome).toStrictEqual({
        code: "FORBIDDEN",
        message: "The OJT totals belong to the Admin report.",
      });
    });
  });
});

describe("application interview and withdrawal", () => {
  it("schedules the interview for a live application", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);
      const applied = await run(apply(seed));
      const scheduledAt = later(4);

      const detail = await run(
        scheduleInterview({
          actor: seed.recruitment.employerActor,
          applicationId: applied.applicationId,
          mode: "onsite",
          notes: "Bring the signed endorsement letter.",
          scheduledAt,
        })
      );

      expect({
        interview: detail.interview,
        nextStepNote: detail.nextStepNote,
        status: detail.status,
      }).toMatchObject({
        interview: {
          mode: "onsite",
          notes: "Bring the signed endorsement letter.",
          scheduledAt,
        },
        nextStepNote: "Interview",
        status: "interview",
      });

      const stored = await db.interview.findFirstOrThrow({
        where: { applicationId: applied.applicationId },
      });

      expect(stored.createdById).toBe(seed.recruitment.employerActor.userId);

      const audits = await db.auditEvent.findMany({
        where: {
          action: "application.interview",
          targetId: applied.applicationId,
        },
      });

      expect({
        count: audits.length,
        outcome: audits[0]?.outcome,
      }).toStrictEqual({ count: 1, outcome: "done" });
    });
  });

  it("refuses an interview without a live application", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);
      const applied = await run(apply(seed));
      await run(
        withdrawApplication({
          actor: seed.student,
          applicationId: applied.applicationId,
          reason: "I chose another posting.",
        })
      );

      const withdrawn = await run(
        outcomeOf(
          scheduleInterview({
            actor: seed.recruitment.employerActor,
            applicationId: applied.applicationId,
            mode: "video",
            scheduledAt: later(4),
          })
        )
      );

      const missing = await run(
        outcomeOf(
          scheduleInterview({
            actor: seed.recruitment.employerActor,
            applicationId: "no-such-application",
            mode: "video",
            scheduledAt: later(4),
          })
        )
      );

      expect(withdrawn).toStrictEqual({
        code: "CONFLICT",
        message: "The application does not take an interview.",
      });
      expect(missing).toStrictEqual({
        code: "NOT_FOUND",
        message: "Application not found.",
      });
      await expect(db.interview.count()).resolves.toBe(0);
    });
  });

  it("stops the employer decision after the withdrawal", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);
      const applied = await run(apply(seed));

      const withdrawn = await run(
        withdrawApplication({
          actor: seed.student,
          applicationId: applied.applicationId,
          reason: "I chose another posting.",
        })
      );

      const decision = await run(
        outcomeOf(
          reviewApplication({
            actor: seed.recruitment.employerActor,
            applicationId: applied.applicationId,
            note: "The company wants a talk.",
            status: "shortlisted",
          })
        )
      );

      expect(withdrawn.status).toBe("withdrawn");
      expect(decision).toStrictEqual({
        code: "CONFLICT",
        message: "The application does not move to that state.",
      });

      const stored = await db.application.findUniqueOrThrow({
        where: { id: applied.applicationId },
      });

      expect(stored.status).toBe("withdrawn");
      await expect(
        db.auditEvent.count({
          where: {
            action: "application.review",
            targetId: applied.applicationId,
          },
        })
      ).resolves.toBe(0);
    });
  });
});

describe("audit archive", () => {
  it("moves the old rows and keeps them", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      await db.auditEvent.create({
        data: {
          action: "placement.end",
          actorId: seed.adminActor.userId,
          actorRole: "admin",
          createdAt: new Date("2026-01-05T00:00:00.000Z"),
          outcome: "done",
          targetId: "old-placement",
          targetType: "placement",
        },
      });
      await db.auditEvent.create({
        data: {
          action: "placement.end",
          actorId: seed.adminActor.userId,
          actorRole: "admin",
          createdAt: new Date("2026-03-05T00:00:00.000Z"),
          outcome: "done",
          targetId: "new-placement",
          targetType: "placement",
        },
      });

      const archived = await run(
        archiveOldAuditRows({ cutoff: new Date("2026-02-01T00:00:00.000Z") })
      );

      const rows = await db.auditEvent.findMany({
        orderBy: { createdAt: "asc" },
      });

      const second = await run(
        archiveOldAuditRows({ cutoff: new Date("2026-02-01T00:00:00.000Z") })
      );

      expect({
        archived,
        firstArchived:
          rows[0]?.archivedAt !== null && rows[0]?.archivedAt !== undefined,
        firstTarget: rows[0]?.targetId,
        rowCount: rows.length,
        second,
        secondArchived: rows[1]?.archivedAt === null,
        secondTarget: rows[1]?.targetId,
      }).toStrictEqual({
        archived: 1,
        firstArchived: true,
        firstTarget: "old-placement",
        rowCount: 2,
        second: 0,
        secondArchived: true,
        secondTarget: "new-placement",
      });
    });
  });
});
