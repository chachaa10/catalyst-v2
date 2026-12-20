import { archiveTerm, createTerm } from "@catalyst-v2/core/academics";
import { expireOffers } from "@catalyst-v2/core/applications";
import { auditForTarget, listAudit } from "@catalyst-v2/core/audit";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  NoticeMailer,
  listNoticesByStatus,
  sendQueuedNotices,
} from "@catalyst-v2/core/notifications";
import {
  endPlacement,
  getPlacement,
  listAdvisers,
  listPlacements,
  reassignPlacementAdviser,
} from "@catalyst-v2/core/placements";
import {
  decideDataRequest,
  listArchive,
  listDataRequests,
  listOwnDataRequests,
  listReportSummaries,
  readArchiveRecord,
  readOjtAggregate,
  submitDataRequest,
} from "@catalyst-v2/core/reporting";
import type { Database } from "@catalyst-v2/db";
import { Effect, Layer, Predicate } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { mapModuleFailure } from "@/lib/server/module-error-mapping.server";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const outcomeOf = Effect.fn("test.outcomeOf")(function* outcomeOf<A, E, R>(
  effect: Effect.Effect<A, E, R>
) {
  return yield* effect.pipe(
    Effect.match({
      onFailure: (error) => {
        const moduleFailure = mapModuleFailure(error);

        if (moduleFailure !== null) {
          return { code: moduleFailure.code, message: moduleFailure.message };
        }

        const code =
          Predicate.isObject(error) &&
          "code" in error &&
          Predicate.isString(error.code)
            ? error.code
            : "UNKNOWN";

        const message =
          Predicate.isObject(error) &&
          "message" in error &&
          Predicate.isString(error.message)
            ? error.message
            : "";

        return { code, message };
      },
      onSuccess: () => ({ code: "ok", message: "" }),
    })
  );
});

interface BaseSeed {
  readonly actor: Actor;
  readonly adminId: bigint;
  readonly companyId: bigint;
  readonly institutionId: bigint;
  readonly institutionSlugId: string;
  readonly programId: bigint;
  readonly sectionId: bigint;
  readonly termId: bigint;
}

const seedBase = async (db: Database) => {
  const { actor, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const term = await db.academicTerm.create({
    data: {
      academicYear: "2026-2027",
      code: "2026-1",
      endDate: new Date("2026-12-18"),
      institutionId: institution,
      name: "2026-2027 First Semester",
      semester: "first",
      slug: "2026-1",
      startDate: new Date("2026-08-16"),
      status: "active",
    },
  });

  const program = await db.program.create({
    data: {
      abbreviation: "BSIT",
      institutionId: institution,
      name: "BS Information Technology",
      ojtStartYear: 3,
      requiredHoursDefault: 300,
      slug: "bsit",
      totalYearLevels: 4,
    },
  });

  const section = await db.section.create({
    data: {
      generatedName: "BSIT 3-A",
      programId: program.id,
      sectionIdentifier: "A",
      slug: "bsit-3a",
      termId: term.id,
      yearLevel: 3,
    },
  });

  const company = await db.company.create({
    data: {
      address: "Cebu City",
      contactEmail: "hr@acme.test",
      contactPhone: "032-123-4567",
      industry: "Information Technology",
      institutionId: institution,
      registeredName: "Acme Ending Co",
      slug: "acme",
      source: "employer_registered",
      status: "verified",
    },
  });

  return {
    actor,
    adminId: BigInt(actor.userId),
    companyId: company.id,
    institutionId: institution,
    institutionSlugId: institutionId,
    programId: program.id,
    sectionId: section.id,
    termId: term.id,
  } satisfies BaseSeed;
};

const makeUser = async (
  db: Database,
  base: BaseSeed,
  input: {
    email: string;
    name: string;
    role: "adviser" | "employer" | "student";
    slug: string;
  }
) =>
  await db.user.create({
    data: {
      email: input.email,
      givenName: input.name.split(" ")[0] ?? input.name,
      institutionId: base.institutionId,
      name: input.name,
      role: input.role,
      slug: input.slug,
      status: "active",
      surname: input.name.split(" ").at(-1) ?? input.name,
    },
  });

const actorFor = (
  base: BaseSeed,
  user: { id: bigint; slug: string },
  role: Actor["role"]
) => ({
  assignmentId: user.slug,
  role,
  scopeId: base.institutionSlugId,
  scopeType: "institution" as const,
  userId: String(user.id),
});

interface SeededStudent {
  readonly actor: Actor;
  readonly enrollmentId: bigint;
  readonly id: bigint;
  readonly studentCode: string;
}

const makeStudent = async (
  db: Database,
  base: BaseSeed,
  input: { name: string; n: number; studentCode: string }
) => {
  const user = await makeUser(db, base, {
    email: `student-${input.n}@test.local`,
    name: input.name,
    role: "student",
    slug: `student-${input.n}`,
  });

  await db.studentProfile.create({
    data: { studentId: input.studentCode, userId: user.id },
  });

  const enrollment = await db.enrollment.create({
    data: {
      programId: base.programId,
      sectionId: base.sectionId,
      slug: `enrollment-${input.n}`,
      studentId: user.id,
      termId: base.termId,
      yearLevel: 3,
    },
  });

  return {
    actor: actorFor(base, user, "student"),
    enrollmentId: enrollment.id,
    id: user.id,
    studentCode: input.studentCode,
  } satisfies SeededStudent;
};

const dayMs = 86_400_000;

const makePlacement = async (
  db: Database,
  base: BaseSeed,
  input: {
    adviserId?: bigint | null;
    companyId?: bigint;
    confirmedAt?: Date;
    officialCompletionDate?: Date | null;
    slug: string;
    status: "active" | "completed" | "terminated";
    student: SeededStudent;
  }
) =>
  await db.placement.create({
    data: {
      adviserId: input.adviserId ?? null,
      companyId: input.companyId ?? base.companyId,
      confirmedAt: input.confirmedAt ?? new Date("2026-08-20T00:00:00.000Z"),
      enrollmentId: input.student.enrollmentId,
      officialCompletionDate: input.officialCompletionDate ?? null,
      officialStartDate: new Date("2026-08-17"),
      positionTitle: "OJT Intern",
      programId: base.programId,
      requiredHoursSnapshot: 300,
      sectionId: base.sectionId,
      slug: input.slug,
      source: "internal",
      status: input.status,
      studentId: input.student.id,
    },
  });

describe("placements through the placements facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("lists placements by search and filters placements by status", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const now = new Date();

      const farCompany = await db.company.create({
        data: {
          address: "Makati",
          contactEmail: "hr@far.test",
          contactPhone: "02-123-4567",
          industry: "Software",
          institutionId: base.institutionId,
          registeredName: "Far Future Co",
          slug: "far-future",
          source: "employer_registered",
          status: "verified",
        },
      });

      const endingStudent = await makeStudent(db, base, {
        name: "Nora Ending",
        n: 1,
        studentCode: "20260001",
      });

      const farStudent = await makeStudent(db, base, {
        name: "Fred Faraway",
        n: 2,
        studentCode: "20260002",
      });

      const doneStudent = await makeStudent(db, base, {
        name: "Dana Completed",
        n: 3,
        studentCode: "20260003",
      });

      await makePlacement(db, base, {
        officialCompletionDate: new Date(now.getTime() + 5 * dayMs),
        slug: "placement-ending-soon",
        status: "active",
        student: endingStudent,
      });

      await makePlacement(db, base, {
        companyId: farCompany.id,
        officialCompletionDate: new Date(now.getTime() + 90 * dayMs),
        slug: "placement-far-future",
        status: "active",
        student: farStudent,
      });

      await makePlacement(db, base, {
        officialCompletionDate: new Date(now.getTime() + 2 * dayMs),
        slug: "placement-completed-soon",
        status: "completed",
        student: doneStudent,
      });

      const byCompany = await run(
        listPlacements({ actor: base.actor, search: "Acme Ending" })
      );

      const byStudentName = await run(
        listPlacements({ actor: base.actor, search: "Nora" })
      );

      const byStudentCode = await run(
        listPlacements({ actor: base.actor, search: "20260002" })
      );

      const active = await run(
        listPlacements({ actor: base.actor, search: "", status: "active" })
      );

      const completed = await run(
        listPlacements({ actor: base.actor, search: "", status: "completed" })
      );

      expect({
        active: active.map((row) => row.id).toSorted(),
        byCompany: byCompany.map((row) => row.id).toSorted(),
        byStudentCode: byStudentCode.map((row) => row.id),
        byStudentName: byStudentName.map((row) => ({
          id: row.id,
          studentCode: row.studentCode,
        })),
        completed: completed.map((row) => row.id),
      }).toStrictEqual({
        active: ["placement-ending-soon", "placement-far-future"],
        byCompany: ["placement-completed-soon", "placement-ending-soon"],
        byStudentCode: ["placement-far-future"],
        byStudentName: [
          { id: "placement-ending-soon", studentCode: "20260001" },
        ],
        completed: ["placement-completed-soon"],
      });
    });
  });

  it("reads one placement by slug and returns NOT_FOUND for a missing placement", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const now = new Date();

      const endingStudent = await makeStudent(db, base, {
        name: "Nora Ending",
        n: 1,
        studentCode: "20260001",
      });

      const ending = await makePlacement(db, base, {
        officialCompletionDate: new Date(now.getTime() + 5 * dayMs),
        slug: "placement-ending-soon",
        status: "active",
        student: endingStudent,
      });

      const detail = await run(
        getPlacement({ actor: base.actor, placementId: ending.slug })
      );

      const missing = await run(
        outcomeOf(
          getPlacement({ actor: base.actor, placementId: "placement-missing" })
        )
      );

      expect({
        detail: {
          companyName: detail.companyName,
          id: detail.id,
          status: detail.status,
          studentCode: detail.studentCode,
        },
        missing,
      }).toStrictEqual({
        detail: {
          companyName: "Acme Ending Co",
          id: "placement-ending-soon",
          status: "active",
          studentCode: "20260001",
        },
        missing: { code: "NOT_FOUND", message: "Placement not found." },
      });
    });
  });

  it("ends an active placement with reason and date, reads it back, and rejects invalid ends", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Ella Endable",
        n: 11,
        studentCode: "20260011",
      });

      const doneStudent = await makeStudent(db, base, {
        name: "Carl Completed",
        n: 12,
        studentCode: "20260012",
      });

      const placement = await makePlacement(db, base, {
        slug: "placement-to-end",
        status: "active",
        student,
      });

      const completed = await makePlacement(db, base, {
        slug: "placement-already-completed",
        status: "completed",
        student: doneStudent,
      });

      const blankReason = await run(
        outcomeOf(
          endPlacement({
            actor: base.actor,
            effectiveDate: "2026-12-01",
            placementId: placement.slug,
            reason: "   ",
          })
        )
      );

      const ended = await run(
        endPlacement({
          actor: base.actor,
          effectiveDate: "2026-12-01",
          placementId: placement.slug,
          reason: "Student withdrew from OJT",
        })
      );

      const detail = await run(
        getPlacement({ actor: base.actor, placementId: placement.slug })
      );

      const stored = await db.placement.findUniqueOrThrow({
        where: { slug: placement.slug },
      });

      const secondEnd = await run(
        outcomeOf(
          endPlacement({
            actor: base.actor,
            effectiveDate: "2026-12-02",
            placementId: placement.slug,
            reason: "Ending again",
          })
        )
      );

      const endCompleted = await run(
        outcomeOf(
          endPlacement({
            actor: base.actor,
            effectiveDate: "2026-12-01",
            placementId: completed.slug,
            reason: "Ending a completed placement",
          })
        )
      );

      const endMissing = await run(
        outcomeOf(
          endPlacement({
            actor: base.actor,
            effectiveDate: "2026-12-01",
            placementId: "placement-missing",
            reason: "Ending a missing placement",
          })
        )
      );

      expect({
        blankReason,
        detail: {
          endsAt: detail.endsAt,
          status: detail.status,
        },
        endCompleted,
        endMissing,
        ended: {
          endedAt: ended.endedAt,
          endedReason: ended.endedReason,
          id: ended.id,
          status: ended.status,
        },
        secondEnd,
        stored: { endReason: stored.endReason, status: stored.status },
      }).toStrictEqual({
        blankReason: {
          code: "VALIDATION",
          message: "A reason is needed to end a placement.",
        },
        detail: {
          endsAt: "2026-12-01T00:00:00.000Z",
          status: "ended",
        },
        endCompleted: {
          code: "CONFLICT",
          message: "Only an active placement can end.",
        },
        endMissing: {
          code: "NOT_FOUND",
          message: "Placement not found.",
        },
        ended: {
          endedAt: "2026-12-01T00:00:00.000Z",
          endedReason: "Student withdrew from OJT",
          id: "placement-to-end",
          status: "ended",
        },
        secondEnd: {
          code: "CONFLICT",
          message: "Only an active placement can end.",
        },
        stored: {
          endReason: "Student withdrew from OJT",
          status: "terminated",
        },
      });
    });
  });

  it("reassigns the adviser of an active placement and rejects invalid reassignments", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const oldAdviser = await makeUser(db, base, {
        email: "old-adviser@test.local",
        name: "Olga Oldadviser",
        role: "adviser",
        slug: "adviser-old",
      });

      const newAdviser = await makeUser(db, base, {
        email: "new-adviser@test.local",
        name: "Nathan Newadviser",
        role: "adviser",
        slug: "adviser-new",
      });

      const outsideAdviser = await makeUser(db, base, {
        email: "outside-adviser@test.local",
        name: "Oscar Outsider",
        role: "adviser",
        slug: "adviser-outside",
      });

      await db.adviserAssignment.create({
        data: {
          adviserId: oldAdviser.id,
          assignedById: base.adminId,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          programId: base.programId,
          sectionId: base.sectionId,
          slug: "assignment-old",
          termId: base.termId,
        },
      });

      await db.adviserAssignment.create({
        data: {
          adviserId: newAdviser.id,
          assignedById: base.adminId,
          createdAt: new Date("2026-01-02T00:00:00.000Z"),
          programId: base.programId,
          sectionId: base.sectionId,
          slug: "assignment-new",
          termId: base.termId,
        },
      });

      const student = await makeStudent(db, base, {
        name: "Rita Reassign",
        n: 21,
        studentCode: "20260021",
      });

      const doneStudent = await makeStudent(db, base, {
        name: "Victor Finished",
        n: 22,
        studentCode: "20260022",
      });

      const placement = await makePlacement(db, base, {
        adviserId: oldAdviser.id,
        slug: "placement-reassign",
        status: "active",
        student,
      });

      const completed = await makePlacement(db, base, {
        adviserId: oldAdviser.id,
        slug: "placement-reassign-done",
        status: "completed",
        student: doneStudent,
      });

      const advisers = await run(listAdvisers({ actor: base.actor }));

      const shortReason = await run(
        outcomeOf(
          reassignPlacementAdviser({
            actor: base.actor,
            adviserId: String(newAdviser.id),
            placementId: placement.slug,
            reason: "abc",
          })
        )
      );

      const outside = await run(
        outcomeOf(
          reassignPlacementAdviser({
            actor: base.actor,
            adviserId: String(outsideAdviser.id),
            placementId: placement.slug,
            reason: "Adviser load rebalance",
          })
        )
      );

      const reassigned = await run(
        reassignPlacementAdviser({
          actor: base.actor,
          adviserId: String(newAdviser.id),
          placementId: placement.slug,
          reason: "Adviser load rebalance",
        })
      );

      const detail = await run(
        getPlacement({ actor: base.actor, placementId: placement.slug })
      );

      const sameAdviser = await run(
        outcomeOf(
          reassignPlacementAdviser({
            actor: base.actor,
            adviserId: String(newAdviser.id),
            placementId: placement.slug,
            reason: "Adviser load rebalance",
          })
        )
      );

      const moveCompleted = await run(
        outcomeOf(
          reassignPlacementAdviser({
            actor: base.actor,
            adviserId: String(newAdviser.id),
            placementId: completed.slug,
            reason: "Adviser load rebalance",
          })
        )
      );

      expect({
        adviserIds: advisers.map((row) => row.id).toSorted(),
        detail: {
          adviserId: detail.adviserId,
          adviserName: detail.adviserName,
        },
        moveCompleted,
        outside,
        reassigned: {
          adviserId: reassigned.adviserId,
          adviserName: reassigned.adviserName,
          id: reassigned.id,
        },
        sameAdviser,
        shortReason,
      }).toStrictEqual({
        adviserIds: [oldAdviser.id, newAdviser.id, outsideAdviser.id]
          .map(String)
          .toSorted(),
        detail: {
          adviserId: String(newAdviser.id),
          adviserName: "Nathan Newadviser",
        },
        moveCompleted: {
          code: "CONFLICT",
          message: "Only an active placement moves.",
        },
        outside: {
          code: "VALIDATION",
          message: "Choose an adviser of this school.",
        },
        reassigned: {
          adviserId: String(newAdviser.id),
          adviserName: "Nathan Newadviser",
          id: "placement-reassign",
        },
        sameAdviser: {
          code: "CONFLICT",
          message: "The placement already holds this adviser.",
        },
        shortReason: {
          code: "VALIDATION",
          message: "Write a reason with 5 characters or more.",
        },
      });
    });
  });
});

describe("data requests through the reporting facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("submits requests as a student, approves one, rejects one, and reads each back", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const now = new Date("2026-06-01T12:00:00.000Z");

      const student = await makeStudent(db, base, {
        name: "Dana Datarequest",
        n: 31,
        studentCode: "20260031",
      });

      const badType = await run(
        outcomeOf(
          submitDataRequest({
            actor: student.actor,
            details: "Please share a copy of my OJT record.",
            now,
            type: "bogus",
          })
        )
      );

      const shortDetails = await run(
        outcomeOf(
          submitDataRequest({
            actor: student.actor,
            details: "short",
            now,
            type: "access",
          })
        )
      );

      const approvedRequest = await run(
        submitDataRequest({
          actor: student.actor,
          details: "Please share a copy of my OJT record.",
          now,
          type: "access",
        })
      );

      const rejectedRequest = await run(
        submitDataRequest({
          actor: student.actor,
          details: "Please erase my proof of acceptance file.",
          now,
          type: "deletion",
        })
      );

      const shortReason = await run(
        outcomeOf(
          decideDataRequest({
            actionTaken: "Record copy sent",
            actor: base.actor,
            decision: "approved",
            id: approvedRequest.id,
            now,
            reason: "short",
          })
        )
      );

      const approved = await run(
        decideDataRequest({
          actionTaken: "Record copy sent",
          actor: base.actor,
          decision: "approved",
          id: approvedRequest.id,
          now,
          reason: "Request verified with the student",
        })
      );

      const rejected = await run(
        decideDataRequest({
          actionTaken: "Request declined",
          actor: base.actor,
          decision: "rejected",
          id: rejectedRequest.id,
          now,
          reason: "Retention rules require keeping the file",
        })
      );

      const decidedAgain = await run(
        outcomeOf(
          decideDataRequest({
            actionTaken: "Record copy sent again",
            actor: base.actor,
            decision: "approved",
            id: approvedRequest.id,
            now,
            reason: "Request verified with the student",
          })
        )
      );

      const approvedList = await run(
        listDataRequests({ actor: base.actor, now, status: "approved" })
      );

      const rejectedList = await run(
        listDataRequests({ actor: base.actor, now, status: "rejected" })
      );

      const own = await run(listOwnDataRequests({ actor: student.actor, now }));

      expect({
        approved: {
          actionTaken: approved.actionTaken,
          id: approved.id,
          status: approved.status,
        },
        approvedList: approvedList.map((row) => row.id),
        badType,
        decidedAgain,
        own: own.map((row) => row.id).toSorted(),
        rejected: {
          actionTaken: rejected.actionTaken,
          id: rejected.id,
          status: rejected.status,
        },
        rejectedDecision: rejectedList[0]?.decision,
        rejectedList: rejectedList.map((row) => row.id),
        shortDetails,
        shortReason,
        submitted: [approvedRequest.status, rejectedRequest.status],
      }).toStrictEqual({
        approved: {
          actionTaken: "Record copy sent",
          id: approvedRequest.id,
          status: "approved",
        },
        approvedList: [approvedRequest.id],
        badType: { code: "VALIDATION", message: "Choose a request type." },
        decidedAgain: {
          code: "CONFLICT",
          message: "The request already has a decision.",
        },
        own: [approvedRequest.id, rejectedRequest.id].toSorted(),
        rejected: {
          actionTaken: "Request declined",
          id: rejectedRequest.id,
          status: "rejected",
        },
        rejectedDecision: "Retention rules require keeping the file",
        rejectedList: [rejectedRequest.id],
        shortDetails: {
          code: "VALIDATION",
          message: "Add at least 10 characters of detail.",
        },
        shortReason: {
          code: "VALIDATION",
          message: "Add at least 10 characters of reason.",
        },
        submitted: ["submitted", "submitted"],
      });
    });
  });
});

describe("audit and archive reads through the facades", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("returns the placement.end audit row filtered by action and target", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Anna Audit",
        n: 41,
        studentCode: "20260041",
      });

      const placement = await makePlacement(db, base, {
        slug: "placement-audit",
        status: "active",
        student,
      });

      await run(
        endPlacement({
          actor: base.actor,
          effectiveDate: "2026-12-01",
          placementId: placement.slug,
          reason: "Student withdrew from OJT",
        })
      );

      const page = await run(
        listAudit({
          actor: base.actor,
          filter: {
            action: "placement.end",
            targetId: placement.slug,
            targetType: "placement",
          },
        })
      );

      const otherAction = await run(
        listAudit({
          actor: base.actor,
          filter: {
            action: "placement.reassign",
            targetId: placement.slug,
            targetType: "placement",
          },
        })
      );

      const trail = await run(
        auditForTarget({
          actor: base.actor,
          targetId: placement.slug,
          targetType: "placement",
        })
      );

      expect({
        otherTotal: otherAction.total,
        row: {
          action: page.rows[0]?.action,
          actorName: page.rows[0]?.actorName,
          outcome: page.rows[0]?.outcome,
          reason: page.rows[0]?.reason,
          targetId: page.rows[0]?.targetId,
          targetType: page.rows[0]?.targetType,
        },
        total: page.total,
        trail: trail.map((row) => row.action),
      }).toStrictEqual({
        otherTotal: 0,
        row: {
          action: "placement.end",
          actorName: "Ada Admin",
          outcome: "done",
          reason: "Student withdrew from OJT",
          targetId: "placement-audit",
          targetType: "placement",
        },
        total: 1,
        trail: ["placement.end"],
      });
    });
  });

  it("archives a term through the academics facade and lists it in the archive with filters", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const created = await run(
        createTerm({
          actor: base.actor,
          endsAt: "2028-12-18",
          semester: "second",
          startsAt: "2028-01-16",
          state: "planned",
        })
      );

      await run(
        archiveTerm({
          actor: base.actor,
          id: created.id,
          reason: "Term completed and filed",
        })
      );

      const today = new Date().toISOString().slice(0, 10);

      const page = await run(
        listArchive({
          actor: base.actor,
          filter: { from: today, to: today, type: "term" },
        })
      );

      const future = await run(
        listArchive({
          actor: base.actor,
          filter: { from: "2999-01-01", to: "2999-01-02", type: "term" },
        })
      );

      const sections = await run(
        listArchive({
          actor: base.actor,
          filter: { from: today, to: today, type: "section" },
        })
      );

      const record = await run(
        readArchiveRecord({ actor: base.actor, id: created.id, type: "term" })
      );

      expect({
        futureCount: future.rows.length,
        page: page.rows.map((row) => ({ id: row.id, type: row.type })),
        record: {
          id: record.id,
          labels: record.fields.map((field) => field.label),
          type: record.type,
        },
        sectionIds: sections.rows.map((row) => row.id),
        sectionTypes: sections.rows.map((row) => row.type),
      }).toStrictEqual({
        futureCount: 0,
        page: [{ id: created.id, type: "term" }],
        record: {
          id: created.id,
          labels: ["Code", "Name", "Period", "State"],
          type: "term",
        },
        sectionIds: [],
        sectionTypes: [],
      });
    });
  });
});

describe("home jobs through the applications and notifications facades", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("expires only the due pending offer and reads the expired state back", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const employer = await makeUser(db, base, {
        email: "employer@test.local",
        name: "Evan Employer",
        role: "employer",
        slug: "employer-1",
      });

      const dueStudent = await makeStudent(db, base, {
        name: "Olga Offered",
        n: 51,
        studentCode: "20260051",
      });

      const openStudent = await makeStudent(db, base, {
        name: "Peter Pending",
        n: 52,
        studentCode: "20260052",
      });

      const posting = await db.posting.create({
        data: {
          availableSlots: 2,
          companyId: base.companyId,
          createdById: employer.id,
          deadline: new Date("2026-12-31"),
          description: "OJT developer training",
          location: "Cebu City",
          positionTitle: "OJT Developer",
          slug: "posting-1",
          status: "published",
          workArrangement: "onsite",
        },
      });

      const dueApplication = await db.application.create({
        data: {
          enrollmentId: dueStudent.enrollmentId,
          postingId: posting.id,
          slug: "application-due",
          status: "offered",
          studentId: dueStudent.id,
        },
      });

      const openApplication = await db.application.create({
        data: {
          enrollmentId: openStudent.enrollmentId,
          postingId: posting.id,
          slug: "application-open",
          status: "offered",
          studentId: openStudent.id,
        },
      });

      const dueOffer = await db.offer.create({
        data: {
          applicationId: dueApplication.id,
          expiresAt: new Date("2026-01-01T00:00:00.000Z"),
          offeredById: employer.id,
          slug: "offer-due",
          status: "pending",
        },
      });

      const openOffer = await db.offer.create({
        data: {
          applicationId: openApplication.id,
          expiresAt: new Date("2027-01-01T00:00:00.000Z"),
          offeredById: employer.id,
          slug: "offer-open",
          status: "pending",
        },
      });

      const result = await run(
        expireOffers({ actor: base.actor, now: "2026-06-01T00:00:00.000Z" })
      );

      const storedDue = await db.offer.findUniqueOrThrow({
        where: { slug: dueOffer.slug },
      });

      const storedApplication = await db.application.findUniqueOrThrow({
        where: { slug: dueApplication.slug },
      });

      const storedOpen = await db.offer.findUniqueOrThrow({
        where: { slug: openOffer.slug },
      });

      expect({
        applicationStatus: storedApplication.status,
        dueOffer: {
          respondedAt: storedDue.respondedAt?.toISOString(),
          status: storedDue.status,
        },
        expired: result.expired,
        offerIds: result.offers.map((offer) => offer.offerId),
        openStatus: storedOpen.status,
      }).toStrictEqual({
        applicationStatus: "expired",
        dueOffer: {
          respondedAt: "2026-06-01T00:00:00.000Z",
          status: "expired",
        },
        expired: 1,
        offerIds: ["offer-due"],
        openStatus: "pending",
      });
    });
  });

  it("sends a queued notice through the mailer stub and reads the sent state back", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const now = new Date("2026-06-01T12:00:00.000Z");

      const student = await makeStudent(db, base, {
        name: "Quinn Queued",
        n: 61,
        studentCode: "20260061",
      });

      const notification = await db.notification.create({
        data: {
          body: "Queued body text",
          notificationType: "deadline",
          recipientId: student.id,
          slug: "notice-queued-1",
          title: "Queued subject",
        },
      });

      await db.job.create({
        data: {
          attempts: 0,
          idempotencyKey: "notification:notice-queued-1",
          jobType: "email_notification",
          payload: {
            recipientEmail: "student-61@test.local",
            template: "admin_data_request",
            variables: {},
          },
          status: "pending",
          subjectId: notification.id,
          subjectSlug: notification.slug,
          subjectType: "notification",
        },
      });

      const sentMessages: { subject: string; text: string; to: string }[] = [];

      const mailer = Layer.succeed(
        NoticeMailer,
        NoticeMailer.of({
          send: (message) =>
            Effect.sync(() => {
              sentMessages.push({ ...message });
            }),
        })
      );

      const result = await run(
        sendQueuedNotices({ now }).pipe(Effect.provide(mailer))
      );

      const sent = await run(
        listNoticesByStatus({ actor: base.actor, status: "sent" })
      );

      const row = sent.find((notice) => notice.id === "notice-queued-1");

      const job = await db.job.findFirstOrThrow({
        where: { subjectId: notification.id },
      });

      expect({
        job: {
          attempts: job.attempts,
          completedAt: job.completedAt?.toISOString(),
          status: job.status,
        },
        result,
        row: {
          attempts: row?.attempts,
          id: row?.id,
          sentAt: row?.sentAt,
          status: row?.status,
        },
        sentMessages,
      }).toStrictEqual({
        job: {
          attempts: 1,
          completedAt: "2026-06-01T12:00:00.000Z",
          status: "completed",
        },
        result: { failed: 0, sent: 1 },
        row: {
          attempts: 1,
          id: "notice-queued-1",
          sentAt: "2026-06-01T12:00:00.000Z",
          status: "sent",
        },
        sentMessages: [
          {
            subject: "Queued subject",
            text: "Queued body text",
            to: "student-61@test.local",
          },
        ],
      });
    });
  });
});

describe("reports through the reporting facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("returns the empty OJT aggregate shape and the seeded totals by status", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const empty = await run(readOjtAggregate({ actor: base.actor }));

      const activeStudent = await makeStudent(db, base, {
        name: "Paul Placed",
        n: 71,
        studentCode: "20260071",
      });

      const doneStudent = await makeStudent(db, base, {
        name: "Dana Done",
        n: 72,
        studentCode: "20260072",
      });

      await makePlacement(db, base, {
        slug: "placement-report-active",
        status: "active",
        student: activeStudent,
      });

      await makePlacement(db, base, {
        slug: "placement-report-done",
        status: "completed",
        student: doneStudent,
      });

      const activeOnly = await run(
        readOjtAggregate({ actor: base.actor, filter: { status: "active" } })
      );

      expect({
        activeOnly: {
          byProgram: activeOnly.byProgram.map((row) => row.programCode),
          byTerm: activeOnly.byTerm.map((row) => row.termId),
          totals: activeOnly.totals,
        },
        empty,
      }).toStrictEqual({
        activeOnly: {
          byProgram: ["BSIT"],
          byTerm: ["2026-1"],
          totals: {
            active: 1,
            completed: 0,
            ended: 0,
            placements: 1,
            recordedMinutes: 0,
          },
        },
        empty: {
          byProgram: [],
          byTerm: [],
          totals: {
            active: 0,
            completed: 0,
            ended: 0,
            placements: 0,
            recordedMinutes: 0,
          },
        },
      });
    });
  });

  it("lists report summaries with a shaped row count per report", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Sally Summary",
        n: 81,
        studentCode: "20260081",
      });

      await makePlacement(db, base, {
        slug: "placement-report-summary",
        status: "active",
        student,
      });

      const summaries = await run(
        listReportSummaries({ actor: base.actor, filter: { allTerms: true } })
      );

      expect({
        globalRowCount: summaries.find((row) => row.slug === "admin-global")
          ?.rowCount,
        progressRowCount: summaries.find(
          (row) => row.slug === "student-progress"
        )?.rowCount,
        slugs: summaries.map((row) => row.slug),
      }).toStrictEqual({
        globalRowCount: 1,
        progressRowCount: 1,
        slugs: [
          "student-progress",
          "company-engagement",
          "adviser-workload",
          "accreditation-compliance",
          "admin-global",
        ],
      });
    });
  });
});
