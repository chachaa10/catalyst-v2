import {
  copyTerm,
  createSection,
  createTerm,
  getCohortSettings,
  listCohortSettings,
  lockCohortSettings,
  overrideTermState,
  previewTermCopy,
  runScheduledTransitions,
  scheduleTermTransitions,
  setAdviserCohortSettings,
  setProgramHoursTarget,
  setRequiredHours,
  setTermState,
  snapshotPlacementCohort,
} from "@catalyst-v2/core/academics";
import type { Actor } from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import { createAppLayer } from "@catalyst-v2/core/layers";
import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@db/index";
import { ManagedRuntime } from "effect";
import type { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { testDatabaseUrl } from "./env";
import type { TestSuite } from "./harness";
import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const run = async <A, E>(
  execute: TestSuite["run"],
  effect: Effect.Effect<A, E, AppServices>
) => await execute(effect);

const seedProgramAndAdviser = async (
  db: Database,
  institutionId: string,
  abbreviation = "BSIS"
) => {
  const admin = await db.orm.public.User.where({
    email: "ada-admin@test.local",
  }).firstOrThrow();

  const program = await db.orm.public.Program.create({
    abbreviation,
    createdById: admin.id,
    institutionId: BigInt(institutionId),
    name: `Bachelor of Science in ${abbreviation}`,
    ojtStartYear: 4,
    requiredHoursDefault: 486,
    slug: abbreviation.toLowerCase(),
    totalYearLevels: 4,
  });

  const adviser = await db.orm.public.User.create({
    email: `adviser-${abbreviation.toLowerCase()}@test.local`,
    givenName: "Annie",
    institutionId: BigInt(institutionId),
    name: "Annie Adviser",
    role: "adviser",
    slug: `adviser-${abbreviation.toLowerCase()}`,
    status: "active",
    surname: "Adviser",
  });

  const adviserActor: Actor = {
    assignmentId: adviser.slug,
    role: "adviser",
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(adviser.id),
  };

  return { adviser, adviserActor, program };
};

const assignProgramAdviser = async (
  db: Database,
  input: {
    adviserId: bigint;
    assignedById: bigint;
    programId: bigint;
    termId: bigint;
  }
) =>
  await db.orm.public.AdviserAssignment.create({
    adviserId: input.adviserId,
    assignedById: input.assignedById,
    programId: input.programId,
    slug: `adviser-${input.termId}-${input.programId}`,
    status: "active",
    termId: input.termId,
  });

const createPlacementForTerm = async (
  db: Database,
  input: {
    enrollmentId: bigint;
    institutionId: string;
    programId: bigint;
    termId: bigint;
    studentId: bigint;
  }
) => {
  const student = await db.orm.public.User.create({
    email: `student-${input.termId}-${input.studentId}@test.local`,
    givenName: "Sam",
    institutionId: BigInt(input.institutionId),
    name: "Sam Student",
    role: "student",
    slug: `student-${input.termId}-${input.studentId}`,
    status: "active",
    surname: "Student",
  });

  const enrollment = await db.orm.public.Enrollment.create({
    programId: input.programId,
    slug: `enrollment-${input.termId}-${student.id}`,
    studentId: student.id,
    termId: input.termId,
    yearLevel: 4,
  });

  const company = await db.orm.public.Company.create({
    address: "Test Address",
    contactEmail: `company-${input.termId}-${student.id}@test.local`,
    contactPhone: "09170000000",
    industry: "Technology",
    institution: (institution) =>
      institution.connect({ id: BigInt(input.institutionId) }),
    registeredName: `Test Company ${input.termId}`,
    slug: `company-${input.termId}-${student.id}`,
    source: "student_submitted",
    status: "verified",
  });

  const placement = await db.orm.public.Placement.create({
    company: (rel) => rel.connect({ id: company.id }),
    enrollment: (rel) => rel.connect({ id: enrollment.id }),
    positionTitle: "OJT Trainee",
    program: (rel) => rel.connect({ id: input.programId }),
    requiredHoursSnapshot: 486,
    slug: `placement-${input.termId}-${student.id}`,
    source: "internal",
    student: (rel) => rel.connect({ id: student.id }),
  });

  return placement;
};

describe("cohort settings, term copying and scheduled transitions", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("validates required hours, PEF threshold and credit ceiling together with humanized field errors", async () => {
    await withTestDatabase(async ({ db, run: execute }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const { adviserActor, program } = await seedProgramAndAdviser(
        db,
        institutionId
      );

      const term = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const termRow = await db.orm.public.AcademicTerm.where({
        slug: term.id,
      }).firstOrThrow();

      await assignProgramAdviser(db, {
        adviserId: BigInt(adviserActor.userId),
        assignedById: BigInt(actor.userId),
        programId: program.id,
        termId: termRow.id,
      });

      const invalidHours = await run(
        execute,
        outcomeOf(
          setRequiredHours({
            actor,
            programId: program.slug,
            requiredHours: 0,
            termId: term.id,
          })
        )
      );

      const adminSetHours = await run(
        execute,
        setRequiredHours({
          actor,
          programId: program.slug,
          requiredHours: 486,
          termId: term.id,
        })
      );

      const adviserDeniedRequiredHours = await run(
        execute,
        outcomeOf(
          setRequiredHours({
            actor: adviserActor,
            programId: program.slug,
            requiredHours: 500,
            termId: term.id,
          })
        )
      );

      const adminDeniedThresholds = await run(
        execute,
        outcomeOf(
          setAdviserCohortSettings({
            actor,
            creditCeilingHours: 500,
            pefThresholdHours: 430,
            programId: program.slug,
            termId: term.id,
          })
        )
      );

      const pefAboveRequired = await run(
        execute,
        outcomeOf(
          setAdviserCohortSettings({
            actor: adviserActor,
            creditCeilingHours: 600,
            pefThresholdHours: 490,
            programId: program.slug,
            termId: term.id,
          })
        )
      );

      const requiredAboveCeiling = await run(
        execute,
        outcomeOf(
          setAdviserCohortSettings({
            actor: adviserActor,
            creditCeilingHours: 480,
            pefThresholdHours: 430,
            programId: program.slug,
            termId: term.id,
          })
        )
      );

      const configured = await run(
        execute,
        setAdviserCohortSettings({
          actor: adviserActor,
          creditCeilingHours: 500,
          overrideJustification: "BSIS IS 181 official ceiling",
          pefThresholdHours: 430,
          programId: program.slug,
          termId: term.id,
        })
      );

      const audits = await db.orm.public.AuditLog.where({
        entityType: "program_cohort_settings",
      })
        .orderBy((x) => x.createdAt.asc())
        .all();

      expect({
        adminSetHours: adminSetHours.requiredHours,
        adviserDeniedRequiredHours: adviserDeniedRequiredHours.code,
        adminDeniedThresholds: adminDeniedThresholds.code,
        invalidHours,
        pefAboveRequired,
        requiredAboveCeiling,
        configured: {
          creditCeilingHours: configured.creditCeilingHours,
          pefThresholdHours: configured.pefThresholdHours,
          requiredHours: configured.requiredHours,
        },
        hasAuditEvents: audits.length >= 3,
      }).toStrictEqual({
        adminSetHours: 486,
        adviserDeniedRequiredHours: "FORBIDDEN",
        adminDeniedThresholds: "FORBIDDEN",
        invalidHours: {
          code: "VALIDATION",
          message: "Enter required OJT hours as a positive whole number.",
        },
        pefAboveRequired: {
          code: "VALIDATION",
          message: "PEF eligibility hours cannot exceed required OJT hours.",
        },
        requiredAboveCeiling: {
          code: "VALIDATION",
          message: "Required OJT hours cannot exceed the credit ceiling.",
        },
        configured: {
          creditCeilingHours: 500,
          pefThresholdHours: 430,
          requiredHours: 486,
        },
        hasAuditEvents: true,
      });
    });
  });

  it("freezes all three settings together before term start and snapshots late entrants", async () => {
    await withTestDatabase(async ({ db, run: execute }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const { adviserActor, program } = await seedProgramAndAdviser(
        db,
        institutionId
      );

      const term = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const termRow = await db.orm.public.AcademicTerm.where({
        slug: term.id,
      }).firstOrThrow();

      await assignProgramAdviser(db, {
        adviserId: BigInt(adviserActor.userId),
        assignedById: BigInt(actor.userId),
        programId: program.id,
        termId: termRow.id,
      });

      await run(
        execute,
        setRequiredHours({
          actor,
          programId: program.slug,
          requiredHours: 486,
          termId: term.id,
        })
      );

      await run(
        execute,
        setAdviserCohortSettings({
          actor: adviserActor,
          creditCeilingHours: 500,
          overrideJustification: "BSIS IS 181 approved program ceiling",
          pefThresholdHours: 430,
          programId: program.slug,
          termId: term.id,
        })
      );

      const locked = await run(
        execute,
        lockCohortSettings({ actor, termId: term.id })
      );

      const adminOverride = await run(
        execute,
        outcomeOf(
          setRequiredHours({
            actor,
            programId: program.slug,
            requiredHours: 490,
            termId: term.id,
          })
        )
      );

      const adviserOverride = await run(
        execute,
        outcomeOf(
          setAdviserCohortSettings({
            actor: adviserActor,
            creditCeilingHours: 520,
            pefThresholdHours: 430,
            programId: program.slug,
            termId: term.id,
          })
        )
      );

      const placement = await createPlacementForTerm(db, {
        enrollmentId: 0n,
        institutionId,
        programId: program.id,
        termId: termRow.id,
        studentId: 1n,
      });

      const snapshot = await run(
        execute,
        snapshotPlacementCohort({
          actor,
          placementId: placement.slug,
        })
      );

      const setting = await run(
        execute,
        getCohortSettings({
          actor,
          programId: program.slug,
          termId: term.id,
        })
      );

      expect({
        lockedCount: locked.length,
        lockedValues: {
          creditCeilingHours: locked[0]?.creditCeilingHours,
          locked: locked[0]?.lockedAt !== null,
          overrideJustification: locked[0]?.overrideJustification,
          pefThresholdHours: locked[0]?.pefThresholdHours,
          requiredHours: locked[0]?.requiredHours,
        },
        adminOverride: adminOverride.code,
        adviserOverride: adviserOverride.code,
        snapshot,
        settingLocked: setting?.lockedAt !== null,
      }).toStrictEqual({
        lockedCount: 1,
        lockedValues: {
          creditCeilingHours: 500,
          locked: true,
          overrideJustification: "BSIS IS 181 approved program ceiling",
          pefThresholdHours: 430,
          requiredHours: 486,
        },
        adminOverride: "CONFLICT",
        adviserOverride: "CONFLICT",
        snapshot: {
          creditCeilingHoursSnapshot: 500,
          pefThresholdHoursSnapshot: 430,
          placementId: placement.slug,
          requiredHoursSnapshot: 486,
        },
        settingLocked: true,
      });
    });
  });

  it("previews and copies settings and section structures only into an upcoming term", async () => {
    await withTestDatabase(async ({ db, run: execute }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const { adviserActor, program } = await seedProgramAndAdviser(
        db,
        institutionId
      );

      const source = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const target = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2028-05-31",
          semester: "second",
          startsAt: "2028-01-11",
          state: "planned",
        })
      );

      const sourceRow = await db.orm.public.AcademicTerm.where({
        slug: source.id,
      }).firstOrThrow();

      await assignProgramAdviser(db, {
        adviserId: BigInt(adviserActor.userId),
        assignedById: BigInt(actor.userId),
        programId: program.id,
        termId: sourceRow.id,
      });

      await run(
        execute,
        setRequiredHours({
          actor,
          programId: program.slug,
          requiredHours: 486,
          termId: source.id,
        })
      );

      await run(
        execute,
        setAdviserCohortSettings({
          actor: adviserActor,
          creditCeilingHours: 500,
          overrideJustification: "BSIS IS 181 approved ceiling",
          pefThresholdHours: 430,
          programId: program.slug,
          termId: source.id,
        })
      );

      const section = await run(
        execute,
        createSection({
          actor,
          programCode: program.slug,
          sectionLetter: "A",
          termCode: source.code,
        })
      );

      await createPlacementForTerm(db, {
        enrollmentId: 0n,
        institutionId,
        programId: program.id,
        termId: sourceRow.id,
        studentId: 1n,
      });

      await db.orm.public.AdviserAssignment.create({
        adviserId: BigInt(adviserActor.userId),
        assignedById: BigInt(actor.userId),
        slug: "source-section-adviser",
        status: "active",
        termId: sourceRow.id,
      });

      const preview = await run(
        execute,
        previewTermCopy({
          actor,
          sourceTermId: source.id,
          targetTermId: target.id,
        })
      );

      expect({
        excluded: preview.excluded,
        sectionNames: preview.sections.map((row) => row.generatedName),
        bsisPreview: preview.settings.find((row) => row.programCode === "BSIS"),
      }).toStrictEqual({
        excluded: {
          adviserAssignments: 2,
          enrollments: 1,
          placements: 1,
          students: 1,
        },
        sectionNames: [section.code],
        bsisPreview: {
          creditCeilingHours: 500,
          locked: false,
          overrideJustification: "BSIS IS 181 approved ceiling",
          pefThresholdHours: 430,
          programCode: "BSIS",
          programId: program.slug,
          requiredHours: 486,
        },
      });

      const copied = await run(
        execute,
        copyTerm({
          actor,
          sourceTermId: source.id,
          targetTermId: target.id,
        })
      );

      const targetSettings = await run(
        execute,
        listCohortSettings({ actor, termId: target.id })
      );

      const targetRow = await db.orm.public.AcademicTerm.where({
        slug: target.id,
      }).firstOrThrow();

      const repeated = await run(
        execute,
        copyTerm({
          actor,
          sourceTermId: source.id,
          targetTermId: target.id,
        })
      );

      expect({
        copied,
        targetSettings,
        targetCounts: await Promise.all([
          db.orm.public.Section.where({ termId: targetRow.id })
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total),
          db.orm.public.Enrollment.where({ termId: targetRow.id })
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total),
          db.orm.public.AdviserAssignment.where({ termId: targetRow.id })
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total),
          db.orm.public.Placement.where((x) =>
            x.enrollment.some((r) => r.termId.eq(targetRow.id))
          )
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total),
        ]),
        repeated,
      }).toStrictEqual({
        copied: { copiedSections: 1, copiedSettings: 1 },
        targetSettings: [
          {
            creditCeilingHours: 500,
            id: targetSettings[0]?.id,
            lockedAt: null,
            lockedById: null,
            overrideById: targetSettings[0]?.overrideById,
            overrideJustification: "BSIS IS 181 approved ceiling",
            pefThresholdHours: 430,
            programCode: "BSIS",
            programId: program.slug,
            requiredHours: 486,
            termCode: target.code,
            termId: target.id,
          },
        ],
        targetCounts: [1, 0, 0, 0],
        repeated: { copiedSections: 0, copiedSettings: 1 },
      });
    });
  });

  it("requires configured hours and freezes the cohort when the term state command activates", async () => {
    await withTestDatabase(async ({ db, run: execute }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const { adviser, adviserActor, program } = await seedProgramAndAdviser(
        db,
        institutionId
      );

      const term = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const row = await db.orm.public.AcademicTerm.where({
        slug: term.id,
      }).firstOrThrow();

      const placement = await createPlacementForTerm(db, {
        enrollmentId: 0n,
        institutionId,
        programId: program.id,
        studentId: 1n,
        termId: row.id,
      });

      const activate = () =>
        setTermState({
          actor,
          id: term.id,
          note: "Open cohort",
          state: "active",
        });

      await expect(run(execute, outcomeOf(activate()))).resolves.toStrictEqual({
        code: "VALIDATION",
        message: "Configure cohort hours before activation for BSIS.",
      });
      expect({
        term: await db.orm.public.AcademicTerm.where({ id: row.id }).first(),
        placement: await db.orm.public.Placement.where({
          id: placement.id,
        }).first(),
      }).toMatchObject({
        term: { status: "upcoming" },
        placement: { pefThresholdHoursSnapshot: null },
      });

      await assignProgramAdviser(db, {
        adviserId: adviser.id,
        assignedById: BigInt(actor.userId),
        programId: program.id,
        termId: row.id,
      });
      await run(
        execute,
        setRequiredHours({
          actor,
          programId: program.slug,
          requiredHours: 490,
          termId: term.id,
        })
      );
      await run(
        execute,
        setAdviserCohortSettings({
          actor: adviserActor,
          creditCeilingHours: 500,
          overrideJustification: "Synthetic cohort ceiling",
          pefThresholdHours: 420,
          programId: program.slug,
          termId: term.id,
        })
      );

      await expect(run(execute, activate())).resolves.toMatchObject({
        state: "active",
      });

      const setting = await run(
        execute,
        getCohortSettings({ actor, programId: program.slug, termId: term.id })
      );

      expect({
        ...setting,
        locked: setting?.lockedAt instanceof Date,
      }).toMatchObject({
        creditCeilingHours: 500,
        locked: true,
        lockedById: actor.userId,
        pefThresholdHours: 420,
        requiredHours: 490,
      });
      await expect(
        db.orm.public.Placement.where({ id: placement.id }).first()
      ).resolves.toMatchObject({
        creditCeilingHoursSnapshot: 500,
        pefThresholdHoursSnapshot: 420,
        requiredHoursSnapshot: 490,
      });
    });
  });

  it("runs deterministic atomic scheduled transitions including Mid Year and single-active-term override", async () => {
    await withTestDatabase(async ({ db, run: execute }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const { adviserActor, program } = await seedProgramAndAdviser(
        db,
        institutionId
      );

      const first = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const midYear = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2028-05-20",
          semester: "summer",
          startsAt: "2028-01-10",
          state: "planned",
        })
      );

      const nextFirst = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2028-12-18",
          semester: "first",
          startsAt: "2028-08-16",
          state: "planned",
        })
      );

      expect(midYear.name).toContain("Mid Year");

      const rows = await db.orm.public.AcademicTerm.where((x) =>
        x.slug.in([first.id, midYear.id, nextFirst.id])
      ).all();

      await db.orm.public.AdviserAssignment.createAll(
        rows.map((row) => ({
          adviserId: BigInt(adviserActor.userId),
          assignedById: BigInt(actor.userId),
          programId: program.id,
          slug: `adviser-${row.id}-${program.id}`,
          status: "active",
          termId: row.id,
        }))
      );

      await run(
        execute,
        setRequiredHours({
          actor,
          programId: program.slug,
          requiredHours: 486,
          termId: first.id,
        })
      );

      await run(
        execute,
        setAdviserCohortSettings({
          actor: adviserActor,
          creditCeilingHours: 500,
          overrideJustification: "BSIS IS 181 approved ceiling",
          pefThresholdHours: 430,
          programId: program.slug,
          termId: first.id,
        })
      );

      await run(
        execute,
        scheduleTermTransitions({
          actor,
          autoActivateAt: "2027-08-01T00:00:00.000Z",
          autoCloseAt: "2027-12-20T00:00:00.000Z",
          termId: first.id,
        })
      );

      await run(
        execute,
        scheduleTermTransitions({
          actor,
          autoActivateAt: "2028-01-01T00:00:00.000Z",
          autoCloseAt: null,
          termId: midYear.id,
        })
      );

      await run(
        execute,
        scheduleTermTransitions({
          actor,
          autoActivateAt: "2028-08-01T00:00:00.000Z",
          autoCloseAt: null,
          termId: nextFirst.id,
        })
      );

      const activatedFirst = await run(
        execute,
        runScheduledTransitions({
          actor,
          now: new Date("2027-08-02T00:00:00.000Z"),
        })
      );

      const repeatedFirst = await run(
        execute,
        runScheduledTransitions({
          actor,
          now: new Date("2027-08-02T00:00:00.000Z"),
        })
      );

      const firstSetting = await run(
        execute,
        getCohortSettings({
          actor,
          programId: program.slug,
          termId: first.id,
        })
      );

      expect({
        midYearName: midYear.name,
        activatedFirst: activatedFirst.activated,
        lockedFirst: activatedFirst.lockedSettings,
        repeatedFirst,
        firstSetting,
      }).toStrictEqual({
        midYearName: "2027-2028 A.Y. Mid Year",
        activatedFirst: [first.id],
        lockedFirst: 1,
        repeatedFirst: {
          activated: [],
          closed: [],
          lockedSettings: 0,
          snapshottedPlacements: 0,
        },
        firstSetting: {
          creditCeilingHours: 500,
          id: firstSetting?.id,
          lockedAt: firstSetting?.lockedAt,
          lockedById: actor.userId,
          overrideById: adviserActor.userId,
          overrideJustification: "BSIS IS 181 approved ceiling",
          pefThresholdHours: 430,
          programCode: "BSIS",
          programId: program.slug,
          requiredHours: 486,
          termCode: first.code,
          termId: first.id,
        },
      });

      const midYearDate = new Date("2028-01-02T00:00:00.000Z");

      const blockedMidYear = await run(
        execute,
        outcomeOf(runScheduledTransitions({ actor, now: midYearDate }))
      );

      expect(blockedMidYear).toStrictEqual({
        code: "VALIDATION",
        message: "Configure cohort hours before activation for BSIS.",
      });
      await expect(
        db.orm.public.AcademicTerm.where((x) =>
          x.slug.in([first.id, midYear.id])
        )
          .select("slug", "status")
          .orderBy((x) => x.startDate.asc())
          .all()
      ).resolves.toStrictEqual([
        { slug: first.id, status: "active" },
        { slug: midYear.id, status: "upcoming" },
      ]);

      const configureHours = async (termId: string) =>
        await run(
          execute,
          setRequiredHours({
            actor,
            programId: program.slug,
            requiredHours: 486,
            termId,
          })
        );

      await configureHours(midYear.id);
      await configureHours(nextFirst.id);

      const activatedMidYear = await run(
        execute,
        runScheduledTransitions({
          actor,
          now: new Date("2028-01-02T00:00:00.000Z"),
        })
      );

      const activeTerms = await db.orm.public.AcademicTerm.where({
        status: "active",
      }).all();

      const overridden = await run(
        execute,
        overrideTermState({
          actor,
          note: "Admin moved the next intake forward.",
          state: "active",
          termId: nextFirst.id,
        })
      );

      const activeAfterOverride = await db.orm.public.AcademicTerm.where({
        status: "active",
      }).all();

      const lockedHoursAttempt = await run(
        execute,
        outcomeOf(
          setRequiredHours({
            actor,
            programId: program.slug,
            requiredHours: 400,
            termId: midYear.id,
          })
        )
      );

      const storedFirst = await db.orm.public.ProgramCohortSettings.where({
        programId: program.id,
      })
        .where((x) => x.term.some((r) => r.slug.eq(first.id)))
        .firstOrThrow();

      expect({
        activatedMidYear: activatedMidYear.activated,
        closedFirst: activatedMidYear.closed.includes(first.id),
        activeTerms: activeTerms.map((row) => row.slug),
        overridden: overridden.activated,
        closedMidYear: overridden.closed,
        activeAfterOverride: activeAfterOverride.map((row) => row.slug),
        lockedHoursAttempt: lockedHoursAttempt.code,
        storedFirst: {
          creditCeilingHours: storedFirst.creditCeilingHours,
          locked: storedFirst.lockedAt !== null,
          overrideJustification: storedFirst.overrideJustification,
          pefThresholdHours: storedFirst.pefThresholdHours,
          requiredHours: storedFirst.requiredHours,
        },
      }).toStrictEqual({
        activatedMidYear: [midYear.id],
        closedFirst: true,
        activeTerms: [midYear.id],
        overridden: [nextFirst.id],
        closedMidYear: [midYear.id],
        activeAfterOverride: [nextFirst.id],
        lockedHoursAttempt: "CONFLICT",
        storedFirst: {
          creditCeilingHours: 500,
          locked: true,
          overrideJustification: "BSIS IS 181 approved ceiling",
          pefThresholdHours: 430,
          requiredHours: 486,
        },
      });
    });
  });

  it("does not create implicit hours and protects Adviser-owned limits during term copy", async () => {
    await withTestDatabase(async ({ db, run: execute }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const { adviserActor, program } = await seedProgramAndAdviser(
        db,
        institutionId
      );

      const adminRow = await db.orm.public.User.where({
        email: "ada-admin@test.local",
      }).firstOrThrow();

      const unconfigured = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const unconfiguredRow = await db.orm.public.AcademicTerm.where({
        slug: unconfigured.id,
      }).firstOrThrow();

      await run(
        execute,
        overrideTermState({
          actor,
          note: "Admin opened the intake.",
          state: "active",
          termId: unconfigured.id,
        })
      );

      const implicitCount = await db.orm.public.ProgramCohortSettings.where({
        termId: unconfiguredRow.id,
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const source = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2028-05-31",
          semester: "second",
          startsAt: "2028-01-11",
          state: "planned",
        })
      );

      const target = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2028-12-18",
          semester: "first",
          startsAt: "2028-08-16",
          state: "planned",
        })
      );

      const targetRow = await db.orm.public.AcademicTerm.where({
        slug: target.id,
      }).firstOrThrow();

      await run(
        execute,
        setRequiredHours({
          actor,
          programId: program.slug,
          requiredHours: 486,
          termId: source.id,
        })
      );
      await assignProgramAdviser(db, {
        adviserId: BigInt(adviserActor.userId),
        assignedById: adminRow.id,
        programId: program.id,
        termId: targetRow.id,
      });
      await run(
        execute,
        setAdviserCohortSettings({
          actor: adviserActor,
          creditCeilingHours: 500,
          overrideJustification: "Approved BSIS ceiling",
          pefThresholdHours: 430,
          programId: program.slug,
          termId: target.id,
        })
      );

      const blockedCopy = await run(
        execute,
        outcomeOf(
          copyTerm({
            actor,
            sourceTermId: source.id,
            targetTermId: target.id,
          })
        )
      );

      expect({
        blockedCopyCode: blockedCopy.code,
        implicitCount,
      }).toStrictEqual({
        blockedCopyCode: "CONFLICT",
        implicitCount: 0,
      });
    });
  });

  it("restricts cohort settings and term copy previews to Admin and actively assigned program-terms", async () => {
    await withTestDatabase(async ({ db, run: execute }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const { adviser, adviserActor, program } = await seedProgramAndAdviser(
        db,
        institutionId,
        "BSIS"
      );

      const other = await seedProgramAndAdviser(db, institutionId, "BSCE");

      const makeRoleActor = async (
        role: "auditor" | "company_representative" | "student"
      ) => {
        const user = await db.orm.public.User.create({
          email: `${role}-cohort@test.local`,
          givenName: "Rae",
          institutionId: BigInt(institutionId),
          name: `Rae ${role}`,
          role,
          slug: `${role}-cohort`,
          status: "active",
          surname: "Role",
        });

        return {
          assignmentId: user.slug,
          role,
          scopeId: institutionId,
          scopeType: "institution",
          userId: String(user.id),
        } satisfies Actor;
      };

      const term = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const nextTerm = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2029-05-31",
          semester: "second",
          startsAt: "2029-01-16",
          state: "planned",
        })
      );

      const termRow = await db.orm.public.AcademicTerm.where({
        slug: term.id,
      }).firstOrThrow();

      await assignProgramAdviser(db, {
        adviserId: adviser.id,
        assignedById: BigInt(actor.userId),
        programId: program.id,
        termId: termRow.id,
      });

      await run(
        execute,
        setRequiredHours({
          actor,
          programId: program.slug,
          requiredHours: 486,
          termId: term.id,
        })
      );
      await run(
        execute,
        setRequiredHours({
          actor,
          programId: other.program.slug,
          requiredHours: 450,
          termId: term.id,
        })
      );
      await run(
        execute,
        setRequiredHours({
          actor,
          programId: program.slug,
          requiredHours: 486,
          termId: nextTerm.id,
        })
      );

      const studentActor = await makeRoleActor("student");
      const representativeActor = await makeRoleActor("company_representative");
      const auditorActor = await makeRoleActor("auditor");

      const ownGet = await run(
        execute,
        getCohortSettings({
          actor: adviserActor,
          programId: program.slug,
          termId: term.id,
        })
      );

      const ownList = await run(
        execute,
        listCohortSettings({ actor: adviserActor, termId: term.id })
      );

      const adminList = await run(
        execute,
        listCohortSettings({ actor, termId: term.id })
      );

      const otherProgramGet = await run(
        execute,
        outcomeOf(
          getCohortSettings({
            actor: adviserActor,
            programId: other.program.slug,
            termId: term.id,
          })
        )
      );

      const otherTermGet = await run(
        execute,
        outcomeOf(
          getCohortSettings({
            actor: adviserActor,
            programId: program.slug,
            termId: nextTerm.id,
          })
        )
      );

      const studentGet = await run(
        execute,
        outcomeOf(
          getCohortSettings({
            actor: studentActor,
            programId: program.slug,
            termId: term.id,
          })
        )
      );

      const studentList = await run(
        execute,
        outcomeOf(listCohortSettings({ actor: studentActor, termId: term.id }))
      );

      const representativeList = await run(
        execute,
        outcomeOf(
          listCohortSettings({
            actor: representativeActor,
            termId: term.id,
          })
        )
      );

      const auditorGet = await run(
        execute,
        outcomeOf(
          getCohortSettings({
            actor: auditorActor,
            programId: program.slug,
            termId: term.id,
          })
        )
      );

      const adminPreview = await run(
        execute,
        outcomeOf(
          previewTermCopy({
            actor,
            sourceTermId: term.id,
            targetTermId: nextTerm.id,
          })
        )
      );

      const adviserPreview = await run(
        execute,
        outcomeOf(
          previewTermCopy({
            actor: adviserActor,
            sourceTermId: term.id,
            targetTermId: nextTerm.id,
          })
        )
      );

      const studentPreview = await run(
        execute,
        outcomeOf(
          previewTermCopy({
            actor: studentActor,
            sourceTermId: term.id,
            targetTermId: nextTerm.id,
          })
        )
      );

      await db.orm.public.AdviserAssignment.where({
        adviserId: adviser.id,
      }).updateAndCount({ revokedAt: new Date() });

      const revokedGet = await run(
        execute,
        outcomeOf(
          getCohortSettings({
            actor: adviserActor,
            programId: program.slug,
            termId: term.id,
          })
        )
      );

      const revokedList = await run(
        execute,
        listCohortSettings({ actor: adviserActor, termId: term.id })
      );

      expect({
        adminListPrograms: adminList
          .map((setting) => setting.programId)
          .toSorted(),
        adminPreview,
        adviserPreview,
        auditorGet,
        otherProgramGet,
        otherTermGet,
        ownGetProgram: ownGet?.programId,
        ownListPrograms: ownList.map((setting) => setting.programId),
        representativeList,
        revokedGet,
        revokedList,
        studentGet,
        studentList,
        studentPreview,
      }).toStrictEqual({
        adminListPrograms: [program.slug, other.program.slug].toSorted(),
        adminPreview: { code: "ok", message: "" },
        adviserPreview: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        auditorGet: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        otherProgramGet: {
          code: "FORBIDDEN",
          message:
            "Your adviser access covers only your assigned program and term.",
        },
        otherTermGet: {
          code: "FORBIDDEN",
          message:
            "Your adviser access covers only your assigned program and term.",
        },
        ownGetProgram: program.slug,
        ownListPrograms: [program.slug],
        representativeList: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        revokedGet: {
          code: "FORBIDDEN",
          message:
            "Your adviser access covers only your assigned program and term.",
        },
        revokedList: [],
        studentGet: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        studentList: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        studentPreview: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
      });
    });
  });

  it("keeps the global program hours target admin-owned and preserves locked cohort targets", async () => {
    await withTestDatabase(async ({ db, run: execute }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const { adviser, adviserActor, program } = await seedProgramAndAdviser(
        db,
        institutionId
      );

      const term = await run(
        execute,
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const termRow = await db.orm.public.AcademicTerm.where({
        slug: term.id,
      }).firstOrThrow();

      await assignProgramAdviser(db, {
        adviserId: adviser.id,
        assignedById: BigInt(actor.userId),
        programId: program.id,
        termId: termRow.id,
      });

      const adminGlobal = await run(
        execute,
        setProgramHoursTarget({
          actor,
          id: program.slug,
          minutes: 300 * 60,
        })
      );

      const adviserGlobal = await run(
        execute,
        outcomeOf(
          setProgramHoursTarget({
            actor: adviserActor,
            id: program.slug,
            minutes: 250 * 60,
          })
        )
      );

      await run(
        execute,
        setRequiredHours({
          actor,
          programId: program.slug,
          requiredHours: 486,
          termId: term.id,
        })
      );
      await run(
        execute,
        setAdviserCohortSettings({
          actor: adviserActor,
          creditCeilingHours: 500,
          overrideJustification: "BSIS IS 181 approved ceiling",
          pefThresholdHours: 430,
          programId: program.slug,
          termId: term.id,
        })
      );
      await run(execute, lockCohortSettings({ actor, termId: term.id }));

      const adviserPostLock = await run(
        execute,
        outcomeOf(
          setProgramHoursTarget({
            actor: adviserActor,
            id: program.slug,
            minutes: 200 * 60,
          })
        )
      );

      const adminPostLock = await run(
        execute,
        setProgramHoursTarget({
          actor,
          id: program.slug,
          minutes: 360 * 60,
        })
      );

      const setting = await run(
        execute,
        getCohortSettings({
          actor,
          programId: program.slug,
          termId: term.id,
        })
      );

      const programRow = await db.orm.public.Program.where({
        id: program.id,
      }).firstOrThrow();

      expect({
        adminGlobalTargetMinutes: adminGlobal.ojtTargetMinutes,
        adminPostLockTargetMinutes: adminPostLock.ojtTargetMinutes,
        adviserGlobal,
        adviserPostLock,
        lockedSetting: {
          creditCeilingHours: setting?.creditCeilingHours,
          locked: setting?.lockedAt instanceof Date,
          pefThresholdHours: setting?.pefThresholdHours,
          requiredHours: setting?.requiredHours,
        },
        storedDefaultHours: programRow.requiredHoursDefault,
      }).toStrictEqual({
        adminGlobalTargetMinutes: 300 * 60,
        adminPostLockTargetMinutes: 360 * 60,
        adviserGlobal: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        adviserPostLock: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        lockedSetting: {
          creditCeilingHours: 500,
          locked: true,
          pefThresholdHours: 430,
          requiredHours: 486,
        },
        storedDefaultHours: 360,
      });
    });
  });

  it("rejects Admin and Adviser saves queued behind activation and snapshots only the frozen values", async () => {
    const db = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });
    const runtime = ManagedRuntime.make(createAppLayer(db));

    try {
      const { actor, institutionId } = await seedAdmin(db);

      const { adviser, adviserActor, program } = await seedProgramAndAdviser(
        db,
        institutionId
      );

      const term = await runtime.runPromise(
        createTerm({
          actor,
          endsAt: "2042-12-18",
          semester: "first",
          startsAt: "2042-08-16",
          state: "planned",
        })
      );

      const { id: termId } = await db.orm.public.AcademicTerm.where({
        slug: term.id,
      }).firstOrThrow();

      const placement = await createPlacementForTerm(db, {
        enrollmentId: 0n,
        institutionId,
        programId: program.id,
        studentId: 1n,
        termId,
      });

      await assignProgramAdviser(db, {
        adviserId: adviser.id,
        assignedById: BigInt(actor.userId),
        programId: program.id,
        termId,
      });
      const cohort = { programId: program.slug, termId: term.id };
      await runtime.runPromise(
        setRequiredHours({ ...cohort, actor, requiredHours: 490 })
      );
      await runtime.runPromise(
        setAdviserCohortSettings({
          ...cohort,
          actor: adviserActor,
          creditCeilingHours: 500,
          overrideJustification: "Synthetic cohort ceiling",
          pefThresholdHours: 420,
        })
      );

      const results = await db.transaction(async (blocker) => {
        const [backend] = await blocker.query(
          blocker.raw.sql`SELECT pg_backend_pid() AS pid`
            .returnsRow({ pid: "pg/int4@1" })
            .build()
        );

        const pid = backend?.pid ?? 0;
        await blocker.orm.public.ProgramCohortSettings.where({ termId })
          .forUpdate()
          .all();

        const waitForBlocked = async (count: number) => {
          await expect
            .poll(async () => {
              const [row] = await db.query(
                db.raw.sql`
                WITH RECURSIVE blocked(pid) AS (
                  SELECT ${pid}::integer
                  UNION
                  SELECT activity.pid FROM pg_stat_activity activity
                  JOIN blocked ON blocked.pid = ANY(pg_blocking_pids(activity.pid))
                  WHERE activity.datname = current_database()
                )
                SELECT count(*)::integer - 1 AS count FROM blocked`
                  .returnsRow({ count: "pg/int4@1" })
                  .build()
              );

              return row?.count;
            })
            .toBe(count);
        };

        const activation = runtime.runPromise(
          outcomeOf(
            setTermState({
              actor,
              id: term.id,
              note: "Open cohort",
              state: "active",
            })
          )
        );

        await waitForBlocked(1);

        const adminSave = runtime.runPromise(
          outcomeOf(setRequiredHours({ ...cohort, actor, requiredHours: 495 }))
        );

        const adviserSave = runtime.runPromise(
          outcomeOf(
            setAdviserCohortSettings({
              ...cohort,
              actor: adviserActor,
              creditCeilingHours: 520,
              overrideJustification: "Later synthetic ceiling",
              pefThresholdHours: 415,
            })
          )
        );

        await waitForBlocked(3);

        return [activation, adminSave, adviserSave];
      });

      const [activation, adminSave, adviserSave] = await Promise.all(results);

      const activatedTerm = await db.orm.public.AcademicTerm.where({
        id: termId,
      }).first();

      expect({ activation, status: activatedTerm?.status }).toStrictEqual({
        activation: { code: "ok", message: "" },
        status: "active",
      });
      expect([adminSave, adviserSave]).toStrictEqual(
        Array.from({ length: 2 }, () => ({
          code: "CONFLICT",
          message:
            "Cohort hour limits cannot be changed after the term starts.",
        }))
      );

      const setting = await runtime.runPromise(
        getCohortSettings({ ...cohort, actor })
      );

      expect(setting?.lockedAt).toBeInstanceOf(Date);
      expect(setting).toMatchObject({
        creditCeilingHours: 500,
        lockedById: actor.userId,
        pefThresholdHours: 420,
        requiredHours: 490,
      });
      await expect(
        db.orm.public.Placement.where({ id: placement.id }).first()
      ).resolves.toMatchObject({
        creditCeilingHoursSnapshot: 500,
        pefThresholdHoursSnapshot: 420,
        requiredHoursSnapshot: 490,
      });
    } finally {
      await runtime.dispose();
      await db.close();
    }
  });
});
