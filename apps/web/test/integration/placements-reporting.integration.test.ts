import { archiveTerm, createTerm } from "@catalyst-v2/core/academics";
import { expireOffers } from "@catalyst-v2/core/applications";
import { auditForTarget, listAudit } from "@catalyst-v2/core/audit";
import { authorizeStoredFileDownload } from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  NoticeMailer,
  listStudentNotices,
  listNoticesByStatus,
  sendQueuedNotices,
} from "@catalyst-v2/core/notifications";
import {
  getCompany,
  listCompanies,
  listCompanyPlacements,
} from "@catalyst-v2/core/organizations";
import {
  endPlacement,
  getPlacement,
  listPlacements,
} from "@catalyst-v2/core/placements";
import {
  exportReport,
  listArchive,
  listReportSummaries,
  queueRoles,
  readArchiveRecord,
  readAdminHome,
  readOjtAggregate,
  readReport,
} from "@catalyst-v2/core/reporting";
import {
  createAccountCorrection,
  reviewAccountCorrection,
  readNewRequestOptions,
  listAssignedCorrections,
} from "@catalyst-v2/core/requests";
import type { Database } from "@catalyst-v2/db";
import { Effect, Layer } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { all } from "../orm-client";
import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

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

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "bsit-3a",
    termId: term.id,
    yearLevel: 3,
  });

  const company = await db.orm.public.Company.create({
    address: "Cebu City",
    contactEmail: "hr@acme.test",
    contactPhone: "032-123-4567",
    industry: "Information Technology",
    institutionId: institution,
    registeredName: "Acme Ending Co",
    slug: "acme",
    source: "employer_registered",
    status: "verified",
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
    role: "adviser" | "company_representative" | "student";
    slug: string;
  }
) =>
  await db.orm.public.User.create({
    email: input.email,
    givenName: input.name.split(" ")[0] ?? input.name,
    institutionId: base.institutionId,
    name: input.name,
    role: input.role,
    slug: input.slug,
    status: "active",
    surname: input.name.split(" ").at(-1) ?? input.name,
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

  await db.orm.public.StudentProfile.create({
    studentId: input.studentCode,
    userId: user.id,
  });

  const enrollment = await db.orm.public.Enrollment.create({
    programId: base.programId,
    sectionId: base.sectionId,
    slug: `enrollment-${input.n}`,
    studentId: user.id,
    termId: base.termId,
    yearLevel: 3,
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
    officialCompletionDate?: string | null;
    slug: string;
    status: "active" | "completed" | "terminated";
    student: SeededStudent;
  }
) =>
  await db.orm.public.Placement.create({
    adviserId: input.adviserId ?? null,
    companyId: input.companyId ?? base.companyId,
    confirmedAt: input.confirmedAt ?? new Date("2026-08-20T00:00:00.000Z"),
    enrollmentId: input.student.enrollmentId,
    officialCompletionDate: input.officialCompletionDate ?? null,
    officialStartDate: "2026-08-17",
    positionTitle: "OJT Intern",
    programId: base.programId,
    requiredHoursSnapshot: 300,
    sectionId: base.sectionId,
    slug: input.slug,
    source: "internal",
    status: input.status,
    studentId: input.student.id,
  });

describe("placements through the placements facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("does not disclose completed placements in the Admin archive or via a direct record lookup", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Dana Completed",
        n: 3,
        studentCode: "20260003",
      });

      const placement = await makePlacement(db, base, {
        slug: "private-placement",
        status: "completed",
        student,
      });

      const archive = await run(
        listArchive({ actor: base.actor, filter: { type: "all" } })
      );

      const direct = await run(
        outcomeOf(
          readArchiveRecord({
            actor: base.actor,
            id: placement.slug,
            type: "placement",
          })
        )
      );

      expect({
        listed: archive.rows.some((row) => row.id === placement.slug),
        code: direct.code,
      }).toStrictEqual({ listed: false, code: "NOT_FOUND" });
    });
  });

  it("lists placements by search and filters placements by status", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const now = new Date();

      const adviser = await makeUser(db, base, {
        email: "assigned@test.local",
        slug: "assigned",
        name: "Assigned Adviser",
        role: "adviser",
      });

      const actor = actorFor(base, adviser, "adviser");

      await db.orm.public.AdviserAssignment.create({
        adviserId: adviser.id,
        assignedById: BigInt(base.actor.userId),
        programId: base.programId,
        slug: "assigned-adviser-assignment",
        status: "active",
        termId: base.termId,
      });

      const farCompany = await db.orm.public.Company.create({
        address: "Makati",
        contactEmail: "hr@far.test",
        contactPhone: "02-123-4567",
        industry: "Software",
        institutionId: base.institutionId,
        registeredName: "Far Future Co",
        slug: "far-future",
        source: "employer_registered",
        status: "verified",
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
        adviserId: adviser.id,
        officialCompletionDate: new Date(now.getTime() + 5 * dayMs)
          .toISOString()
          .slice(0, 10),
        slug: "placement-ending-soon",
        status: "active",
        student: endingStudent,
      });

      await makePlacement(db, base, {
        adviserId: adviser.id,
        companyId: farCompany.id,
        officialCompletionDate: new Date(now.getTime() + 90 * dayMs)
          .toISOString()
          .slice(0, 10),
        slug: "placement-far-future",
        status: "active",
        student: farStudent,
      });

      await makePlacement(db, base, {
        adviserId: adviser.id,
        officialCompletionDate: new Date(now.getTime() + 2 * dayMs)
          .toISOString()
          .slice(0, 10),
        slug: "placement-completed-soon",
        status: "completed",
        student: doneStudent,
      });

      const byCompany = await run(
        listPlacements({ actor, search: "Acme Ending" })
      );

      const byStudentName = await run(
        listPlacements({ actor, search: "Nora" })
      );

      const byStudentCode = await run(
        listPlacements({ actor, search: "20260002" })
      );

      const active = await run(
        listPlacements({ actor, search: "", status: "active" })
      );

      const completed = await run(
        listPlacements({ actor, search: "", status: "completed" })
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

  it("excludes external placements from representative searches and direct reads even after claim", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Private Student",
        n: 72,
        studentCode: "20260072",
      });

      const rep = await makeUser(db, base, {
        name: "Host Owner",
        slug: "host-owner",
        email: "owner@example.org",
        role: "company_representative",
      });

      const file = await db.orm.public.File.create({
        slug: "proof-private",
        storageKey: "proof-private",
        originalFilename: "proof.pdf",
        mimeType: "application/pdf",
        sizeBytes: 20n,
        uploadedById: student.id,
      });

      const request = await db.orm.public.ExternalPlacementRequest.create({
        slug: "private-proposal",
        studentId: student.id,
        companyId: base.companyId,
        proofOfAcceptanceFileId: file.id,
        positionTitle: "Designer",
        status: "confirmed",
        companyReviewStatus: "approved",
      });

      const placement = await db.orm.public.Placement.create({
        companyId: base.companyId,
        externalRequestId: request.id,
        source: "external",
        studentId: student.id,
        programId: base.programId,
        slug: "private-placement",
        positionTitle: "Designer",
        requiredHoursSnapshot: 300,
        status: "active",
      });

      const actor = {
        ...actorFor(base, rep, "company_representative"),
        scopeType: "company" as const,
        scopeId: "acme",
      };

      const read = async (viewer = actor) => ({
        proof: await run(
          authorizeStoredFileDownload({
            actor: viewer,
            grantRole: viewer.role,
            grantUserId: viewer.userId,
            storageKey: file.storageKey,
          })
        ),
        list: await run(listPlacements({ actor: viewer, search: "" })),
        search: await run(listPlacements({ actor: viewer, search: "Private" })),
        direct: await run(
          outcomeOf(
            getPlacement({ actor: viewer, placementId: placement.slug })
          )
        ),
      });

      const hidden = {
        proof: "not_found",
        list: [],
        search: [],
        direct: { code: "NOT_FOUND", message: "Placement not found." },
      };

      const beforeClaim = await read();
      await db.orm.public.Company.where({ id: base.companyId }).updateFirst({
        employerUserId: rep.id,
      });
      const afterClaim = await read();
      const claimedList = await run(listCompanyPlacements({ actor }));

      const successor = await makeUser(db, base, {
        name: "Replacement",
        slug: "replacement",
        email: "replacement@example.org",
        role: "company_representative",
      });

      await db.orm.public.Company.where({ id: base.companyId }).updateFirst({
        employerUserId: successor.id,
      });

      const replacement = {
        ...actor,
        userId: String(successor.id),
        assignmentId: successor.slug,
      };

      const afterReplacement = await read(replacement);
      const former = await read();
      expect([beforeClaim, afterClaim, afterReplacement, former]).toStrictEqual(
        [hidden, hidden, hidden, hidden]
      );
      await expect(
        run(
          outcomeOf(
            exportReport({
              actor: replacement,
              filter: {},
              slug: "student-progress",
              now: new Date(),
            })
          )
        )
      ).resolves.toMatchObject({ code: "FORBIDDEN" });

      const detail = await run(
        getCompany({ actor: replacement, companyId: "acme" })
      );

      const listed = await run(listCompanies({ actor, search: "Acme" }));

      const companyPlacements = await run(
        listCompanyPlacements({ actor: replacement })
      );

      expect({
        claimedList,
        activePlacements: detail.activePlacements,
        companyPlacements: companyPlacements.map((row) => row.id),
        listed: listed.map((row) => ({
          activePlacements: row.activePlacements,
          id: row.id,
        })),
      }).toStrictEqual({
        claimedList: [],
        activePlacements: 0,
        companyPlacements: [],
        listed: [],
      });
      await expect(
        run(
          outcomeOf(
            exportReport({
              actor,
              filter: {},
              slug: "student-progress",
              now: new Date(),
            })
          )
        )
      ).resolves.toMatchObject({ code: "FORBIDDEN" });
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
        officialCompletionDate: new Date(now.getTime() + 5 * dayMs)
          .toISOString()
          .slice(0, 10),
        slug: "placement-ending-soon",
        status: "active",
        student: endingStudent,
      });

      const detail = await run(
        getPlacement({ actor: endingStudent.actor, placementId: ending.slug })
      );

      const missing = await run(
        outcomeOf(
          getPlacement({
            actor: endingStudent.actor,
            placementId: "placement-missing",
          })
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
});

describe("account correction review", () => {
  it("applies a reviewed name once and leaves unverified email changes pending", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Dana Student",
        n: 4,
        studentCode: "20260004",
      });

      const draft = {
        studentId: "20260004",
        givenName: "Dana",
        email: "student-4@test.local",
        surname: "Corrected",
        reason: "School record updated",
      };

      const created = await run(
        createAccountCorrection({ actor: student.actor, draft })
      );

      const approval = {
        actor: base.actor,
        slug: created.slug,
        decision: "approved" as const,
        reason: "Verified school record",
      };

      const denied = await run(
        outcomeOf(
          reviewAccountCorrection({ ...approval, actor: student.actor })
        )
      );

      await run(reviewAccountCorrection(approval));
      const repeat = await run(outcomeOf(reviewAccountCorrection(approval)));

      const email = await run(
        createAccountCorrection({
          actor: student.actor,
          draft: { ...draft, email: "changed@test.local" },
        })
      );

      const blocked = await run(
        reviewAccountCorrection({ ...approval, slug: email.slug })
      );

      const options = await run(
        readNewRequestOptions({ actor: student.actor })
      );

      const notices = await run(
        listStudentNotices({
          actor: student.actor,
          category: null,
          from: null,
          to: null,
          view: null,
          search: null,
        })
      );

      expect({
        denied: denied.code,
        repeat: repeat.code,
        blocked,
        surname: options.correction?.surname,
        email: options.correction?.email,
        notices: notices.items.map((item) => item.title),
      }).toStrictEqual({
        denied: "FORBIDDEN",
        repeat: "CONFLICT",
        blocked: "verification_required",
        surname: "Corrected",
        email: "student-4@test.local",
        notices: ["Account correction approved"],
      });
    });
  });

  it("routes student corrections to the active Admin and denies the requester access to the review queue", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Dana Student",
        n: 4,
        studentCode: "20260004",
      });

      const created = await run(
        createAccountCorrection({
          actor: student.actor,
          draft: {
            studentId: "20260004",
            givenName: "Dana",
            email: "student-4@test.local",
            surname: "Corrected",
            reason: "School record updated",
          },
        })
      );

      const queue = await run(listAssignedCorrections({ actor: base.actor }));

      const denied = await run(
        outcomeOf(listAssignedCorrections({ actor: student.actor }))
      );

      expect({
        slugs: queue.map((row) => row.slug),
        denied: denied.code,
      }).toStrictEqual({ slugs: [created.slug], denied: "FORBIDDEN" });
    });
  });
});

describe("retired data request services", () => {
  it("does not export dedicated privacy request services from the facades", async () => {
    const reporting = await import("@catalyst-v2/core/reporting");
    const students = await import("@catalyst-v2/core/students");

    expect({
      reporting: [
        "decideDataRequest",
        "listDataRequests",
        "listOwnDataRequests",
        "submitDataRequest",
      ].filter((name) => name in reporting),
      students: ["listDataRequests", "requestDataSubject"].filter(
        (name) => name in students
      ),
    }).toStrictEqual({ reporting: [], students: [] });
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
        outcomeOf(
          endPlacement({
            actor: base.actor,
            effectiveDate: "2026-12-01",
            placementId: placement.slug,
            reason: "Student withdrew from OJT",
          })
        )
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
          outcome: "denied",
          reason: "no permission",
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
          labels: ["Code", "Name", "Period", "State", "Archived by", "Reason"],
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
        role: "company_representative",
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

      const posting = await db.orm.public.Posting.create({
        availableSlots: 2,
        companyId: base.companyId,
        createdById: employer.id,
        deadline: "2026-12-31",
        description: "OJT developer training",
        location: "Cebu City",
        positionTitle: "OJT Developer",
        slug: "posting-1",
        status: "published",
        workArrangement: "onsite",
      });

      const dueApplication = await db.orm.public.Application.create({
        enrollmentId: dueStudent.enrollmentId,
        postingId: posting.id,
        slug: "application-due",
        status: "offered",
        studentId: dueStudent.id,
      });

      const openApplication = await db.orm.public.Application.create({
        enrollmentId: openStudent.enrollmentId,
        postingId: posting.id,
        slug: "application-open",
        status: "offered",
        studentId: openStudent.id,
      });

      const dueOffer = await db.orm.public.Offer.create({
        applicationId: dueApplication.id,
        expiresAt: new Date("2026-01-01T00:00:00.000Z"),
        offeredById: employer.id,
        slug: "offer-due",
        status: "pending",
      });

      const openOffer = await db.orm.public.Offer.create({
        applicationId: openApplication.id,
        expiresAt: new Date("2027-01-01T00:00:00.000Z"),
        offeredById: employer.id,
        slug: "offer-open",
        status: "pending",
      });

      const result = await run(
        expireOffers({ actor: base.actor, now: "2026-06-01T00:00:00.000Z" })
      );

      const storedDue = await db.orm.public.Offer.where({
        slug: dueOffer.slug,
      }).firstOrThrow();

      const storedApplication = await db.orm.public.Application.where({
        slug: dueApplication.slug,
      }).firstOrThrow();

      const storedOpen = await db.orm.public.Offer.where({
        slug: openOffer.slug,
      }).firstOrThrow();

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

      const notification = await db.orm.public.Notification.create({
        body: "Queued body text",
        notificationType: "deadline",
        recipientId: student.id,
        slug: "notice-queued-1",
        title: "Queued subject",
      });

      await db.orm.public.Job.create({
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

      const job = await db.orm.public.Job.where({
        subjectId: notification.id,
      }).firstOrThrow();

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

  it("omits dedicated privacy requests from Admin home queues and cards", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Privacy Student",
        n: 88,
        studentCode: "20260088",
      });

      await db.orm.public.PrivacyRequest.create({
        description: "Legacy privacy intake",
        requestType: "access",
        requesterId: student.id,
        slug: "legacy-privacy-home",
        status: "pending",
      });

      const home = await run(
        readAdminHome({ actor: base.actor, now: new Date() })
      );

      expect(queueRoles.map(String)).not.toContain("data-requests");
      expect({
        countsHaveDataRequests: Object.hasOwn(home.counts, "dataRequests"),
        dataRequestCards: home.cards.filter(
          (card) =>
            card.key === "data-requests" || card.href.includes("data-request")
        ),
      }).toStrictEqual({
        countsHaveDataRequests: false,
        dataRequestCards: [],
      });
    });
  });

  it("refreshes Admin work queues after resolution and excludes superseded activation failures", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const adviser = await makeUser(db, base, {
        role: "adviser",
        name: "Test Adviser",
        slug: "test-adviser",
        email: "adviser@test.local",
      });

      const user = await makeUser(db, base, {
        role: "student",
        name: "Test Pending",
        slug: "test-pending",
        email: "pending@test.local",
      });

      await db.orm.public.User.where({ id: user.id }).updateFirst({
        status: "pending_activation",
      });

      const activation = {
        jobType: "email_notification" as const,
        subjectType: "activation",
        subjectId: user.id,
      };

      await db.orm.public.Job.create({ ...activation, status: "failed" });
      await db.orm.public.SystemSetting.create({
        settingKey: "health.open_incidents",
        settingValue: ["backup"],
      });
      await db.orm.public.AccountCorrectionRequest.create({
        proposedChanges: { givenName: "Ana" },
        reason: "Name correction",
        recordVersion: 1,
        requesterId: adviser.id,
        reviewerId: base.adminId,
        slug: "queue-correction",
        targetUserId: adviser.id,
      });

      const home = async () =>
        await run(readAdminHome({ actor: base.actor, now: new Date() }));

      const initial = await home();
      expect(initial.work).toBeNull();

      const pending = await run(
        readAdminHome({
          actor: base.actor,
          now: new Date(),
          queue: "activations",
        })
      );

      expect(pending.work?.items).toStrictEqual(["pending@test.local"]);

      const denied = await run(
        outcomeOf(
          readAdminHome({
            actor: actorFor(base, adviser, "adviser"),
            now: new Date(),
            queue: "activations",
          })
        )
      );

      expect(denied.code).toBe("FORBIDDEN");
      expect(initial.cards).toStrictEqual(
        expect.arrayContaining([
          expect.objectContaining({
            href: "/admin?queue=programs#work-items",
            value: 1,
          }),
          expect.objectContaining({
            href: "/admin?queue=activations#work-items",
            value: 1,
          }),
          expect.objectContaining({ href: "/admin/corrections", value: 1 }),
          expect.objectContaining({ href: "/admin/system-health", value: 1 }),
        ])
      );
      await db.orm.public.AdviserAssignment.create({
        slug: "new-coverage",
        programId: base.programId,
        termId: base.termId,
        assignedById: base.adminId,
        adviserId: adviser.id,
      });
      await db.orm.public.Job.create({ ...activation, status: "pending" });
      await db.orm.public.SystemSetting.where(all()).deleteAll();
      await db.orm.public.AccountCorrectionRequest.where(all()).deleteAll();
      const refreshed = await home();
      expect(refreshed.cards.filter((card) => card.value > 0)).toStrictEqual(
        []
      );
    });
  });

  it("counts original cohort students once across placement paths and denies students", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "A Student",
        n: 91,
        studentCode: "C91",
      });

      const second = await makeStudent(db, base, {
        name: "B Student",
        n: 92,
        studentCode: "C92",
      });

      await makeStudent(db, base, {
        name: "C Student",
        n: 93,
        studentCode: "C93",
      });

      const first = await makePlacement(db, base, {
        student,
        slug: "first",
        status: "active",
      });

      const moved = await db.orm.public.Section.create({
        generatedName: "BSIT 3-B",
        programId: base.programId,
        sectionIdentifier: "B",
        slug: "bsit-3b",
        termId: base.termId,
        yearLevel: 3,
      });

      await db.orm.public.Enrollment.where({
        id: student.enrollmentId,
      }).updateFirst({ sectionId: moved.id });

      await makePlacement(db, base, {
        student,
        slug: "previous",
        status: "terminated",
      });

      const external = await makePlacement(db, base, {
        student: second,
        slug: "second",
        status: "active",
      });

      await db.orm.public.Placement.where({ id: external.id }).updateFirst({
        source: "external",
        officialStartDate: null,
      });
      const now = new Date();
      const home = (actor: Actor) => readAdminHome({ actor, now });
      const before = await run(home(base.actor));
      expect(before.cohort).toStrictEqual({
        enrolled: 3,
        withPlacement: 2,
        deployed: 1,
        completed: 0,
      });
      await db.orm.public.Placement.where({ id: first.id }).updateFirst({
        status: "completed",
        completedAt: new Date(),
      });
      const after = await run(home(base.actor));
      expect(after.cohort).toStrictEqual({
        enrolled: 3,
        withPlacement: 2,
        deployed: 1,
        completed: 1,
      });
      const denied = await run(outcomeOf(home(student.actor)));
      expect(denied.code).not.toBe("ok");
    });
  });

  it("counts cohort placements across overlaps, missing dates and no active term", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const first = await makeStudent(db, base, {
        name: "Cohort One",
        n: 101,
        studentCode: "C101",
      });

      const second = await makeStudent(db, base, {
        name: "Cohort Two",
        n: 102,
        studentCode: "C102",
      });

      const third = await makeStudent(db, base, {
        name: "Cohort Three",
        n: 103,
        studentCode: "C103",
      });

      await makeStudent(db, base, {
        name: "Cohort Four",
        n: 104,
        studentCode: "C104",
      });

      const completed = await makePlacement(db, base, {
        slug: "cohort-completed",
        status: "active",
        student: first,
      });

      await db.orm.public.Placement.where({ id: completed.id }).updateFirst({
        status: "completed",
        completedAt: new Date("2026-12-01T00:00:00.000Z"),
        officialStartDate: "2026-08-17",
      });

      const unstarted = await makePlacement(db, base, {
        slug: "cohort-unstarted",
        status: "terminated",
        student: first,
      });

      await db.orm.public.Placement.where({ id: unstarted.id }).updateFirst({
        officialStartDate: null,
      });

      await makePlacement(db, base, {
        slug: "cohort-missing-completed-at",
        status: "completed",
        student: second,
      });

      const strayCompletedAt = await makePlacement(db, base, {
        slug: "cohort-stray-completed-at",
        status: "active",
        student: third,
      });

      await db.orm.public.Placement.where({
        id: strayCompletedAt.id,
      }).updateFirst({
        completedAt: new Date("2026-12-01T00:00:00.000Z"),
        officialStartDate: null,
      });

      const now = new Date();
      const home = await run(readAdminHome({ actor: base.actor, now }));

      expect(home.cohort).toStrictEqual({
        enrolled: 4,
        withPlacement: 3,
        deployed: 2,
        completed: 1,
      });

      await db.orm.public.AcademicTerm.where({ id: base.termId }).updateFirst({
        status: "closed",
      });

      const withoutTerm = await run(readAdminHome({ actor: base.actor, now }));

      expect({
        cohort: withoutTerm.cohort,
        term: withoutTerm.term,
      }).toStrictEqual({
        cohort: null,
        term: null,
      });
    });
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

  it("limits Admin generic reports to aggregate data", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const forbidden = {
        code: "FORBIDDEN",
        message: "You do not have permission for this action.",
      };

      const global = await run(
        readReport({
          actor: base.actor,
          filter: {},
          slug: "admin-global",
        })
      );

      const progress = await run(
        outcomeOf(
          readReport({
            actor: base.actor,
            filter: {},
            slug: "student-progress",
          })
        )
      );

      const exported = await run(
        outcomeOf(
          exportReport({
            actor: base.actor,
            filter: {},
            now: new Date(),
            slug: "student-progress",
          })
        )
      );

      const globalExport = await run(
        outcomeOf(
          exportReport({
            actor: base.actor,
            filter: {},
            now: new Date(),
            slug: "admin-global",
          })
        )
      );

      const summaries = await run(
        listReportSummaries({ actor: base.actor, filter: {} })
      );

      expect({
        global: global.kind,
        globalExport,
        progress,
        exported,
        slugs: summaries.map((row) => row.slug),
      }).toStrictEqual({
        global: "summary",
        globalExport: forbidden,
        progress: forbidden,
        exported: forbidden,
        slugs: ["admin-global"],
      });
    });
  });

  it("denies students access to operational reports", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Report Denied Student",
        n: 94,
        studentCode: "20260094",
      });

      const forbidden = {
        code: "FORBIDDEN",
        message: "You do not have permission for this action.",
      };

      const progress = await run(
        outcomeOf(
          readReport({
            actor: student.actor,
            filter: {},
            slug: "student-progress",
          })
        )
      );

      const summaries = await run(
        outcomeOf(listReportSummaries({ actor: student.actor, filter: {} }))
      );

      const exported = await run(
        outcomeOf(
          exportReport({
            actor: student.actor,
            filter: {},
            now: new Date(),
            slug: "student-progress",
          })
        )
      );

      expect([progress, summaries, exported]).toStrictEqual([
        forbidden,
        forbidden,
        forbidden,
      ]);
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
        slugs: summaries.map((row) => row.slug),
      }).toStrictEqual({
        globalRowCount: 1,
        slugs: ["admin-global"],
      });
    });
  });
});
