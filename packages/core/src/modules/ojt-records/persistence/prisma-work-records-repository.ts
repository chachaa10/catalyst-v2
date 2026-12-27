import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import type { OjtRecordsDatabaseReason } from "@core/modules/ojt-records/application/errors/database";
import {
  ojtRecordsConflictError,
  ojtRecordsDatabaseError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "@core/modules/ojt-records/application/ojt-records-errors";
import type {
  CreateHoldInput,
  CreateMoaCoverageInput,
  CreateOvertimeAuthorizationInput,
  DecideOvertimeAuthorizationInput,
  LedgerPlacementFacts,
  MoaCoverageRow,
  OvertimeAuthorizationRow,
  PlacementHoldRow,
  SharedMoaCoverageRow,
  ReleaseHoldInput,
  WorkPlacementContext,
} from "@core/modules/ojt-records/application/ports/work-records-repository";
import {
  requirementSubmissionModeOf,
  submissionRequirementSatisfied,
} from "@core/modules/ojt-records/domain/work-eligibility";
import { toBigIntId } from "@core/shared/keys";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

const run = <A>(reason: OjtRecordsDatabaseReason, tryRun: () => Promise<A>) =>
  Effect.tryPromise({
    catch: (cause) => ojtRecordsDatabaseError(reason, cause),
    try: tryRun,
  });

const dateKeyOf = (value: Date | null | undefined) =>
  value === null || value === undefined
    ? null
    : value.toISOString().slice(0, 10);

const isoOf = (value: Date | null | undefined) =>
  value === null || value === undefined ? null : value.toISOString();

const idOf = (value: bigint | null | undefined) =>
  value === null || value === undefined ? null : String(value);

const requiredId = (value: string) => toBigIntId(value);

const mapPlacementEnrollment = (row: {
  enrollment: {
    termId: bigint;
    term: { endDate: Date } | null;
    yearLevel: number;
  } | null;
  section: {
    generatedName: string;
    id: bigint;
    term: { endDate: Date; id: bigint };
    termId: bigint;
    yearLevel: number;
  } | null;
}) => ({
  sectionId: idOf(row.section?.id),
  sectionName: row.section?.generatedName ?? null,
  semesterEndDate: dateKeyOf(
    row.enrollment?.term?.endDate ?? row.section?.term.endDate
  ),
  termId: idOf(row.enrollment?.termId ?? row.section?.termId ?? null),
  yearLevel: row.enrollment?.yearLevel ?? row.section?.yearLevel ?? null,
});

const mapPlacement = (row: {
  adviser: { id: bigint; name: string } | null;
  adviserId: bigint | null;
  branch: { location: { address: string } } | null;
  carryOverMinutes: number;
  company: {
    employerUserId: bigint | null;
    id: bigint;
    registeredName: string;
  };
  confirmedAt: Date;
  creditCeilingHoursSnapshot: number | null;
  deployedAt: Date | null;
  enrollment: {
    termId: bigint;
    term: { endDate: Date } | null;
    yearLevel: number;
  } | null;
  externalRequestId: bigint | null;
  id: bigint;
  officialStartDate: Date | null;
  pefThresholdHoursSnapshot: number | null;
  positionTitle: string;
  program: { abbreviation: string; id: bigint; name: string };
  requiredHoursSnapshot: number;
  schedule: string | null;
  section: {
    generatedName: string;
    id: bigint;
    term: { endDate: Date; id: bigint };
    termId: bigint;
    yearLevel: number;
  } | null;
  slug: string;
  source: string;
  status: string;
  student: {
    email: string;
    id: bigint;
    name: string;
    studentProfile: { studentId: string } | null;
  };
  studentId: bigint;
}) =>
  ({
    adviserId: idOf(row.adviserId ?? row.adviser?.id),
    adviserName: row.adviser?.name ?? null,
    branchName: row.branch?.location.address ?? null,
    carryOverMinutes: row.carryOverMinutes,
    companyEmployerUserId: idOf(row.company.employerUserId),
    companyId: String(row.company.id),
    companyName: row.company.registeredName,
    confirmedAt: row.confirmedAt.toISOString(),
    creditCeilingHoursSnapshot: row.creditCeilingHoursSnapshot,
    deployedAt: isoOf(row.deployedAt),
    externalRequestId: idOf(row.externalRequestId),
    officialStartDate: dateKeyOf(row.officialStartDate),
    pefThresholdHoursSnapshot: row.pefThresholdHoursSnapshot,
    placementId: String(row.id),
    positionTitle: row.positionTitle,
    programCode: row.program.abbreviation,
    programId: String(row.program.id),
    programName: row.program.name,
    requiredHoursSnapshot: row.requiredHoursSnapshot,
    schedule: row.schedule,
    source: row.source === "external" ? "external" : "internal",
    status: row.status,
    studentEmail: row.student.email,
    studentId: String(row.student.id),
    studentName: row.student.name,
    studentNumber: row.student.studentProfile?.studentId ?? null,
    slug: row.slug,
    ...mapPlacementEnrollment(row),
  }) satisfies WorkPlacementContext;

const placementSelect = {
  adviser: { select: { id: true, name: true } },
  adviserId: true,
  branch: { select: { location: { select: { address: true } } } },
  carryOverMinutes: true,
  company: {
    select: { employerUserId: true, id: true, registeredName: true },
  },
  confirmedAt: true,
  creditCeilingHoursSnapshot: true,
  deployedAt: true,
  enrollment: {
    select: {
      termId: true,
      term: { select: { endDate: true } },
      yearLevel: true,
    },
  },
  externalRequestId: true,
  id: true,
  officialStartDate: true,
  pefThresholdHoursSnapshot: true,
  positionTitle: true,
  program: { select: { abbreviation: true, id: true, name: true } },
  requiredHoursSnapshot: true,
  schedule: true,
  section: {
    select: {
      generatedName: true,
      id: true,
      term: { select: { endDate: true, id: true } },
      termId: true,
      yearLevel: true,
    },
  },
  slug: true,
  source: true,
  status: true,
  student: {
    select: {
      email: true,
      id: true,
      name: true,
      studentProfile: { select: { studentId: true } },
    },
  },
  studentId: true,
} as const;

type PlacementRow = Prisma.PlacementGetPayload<{
  select: typeof placementSelect;
}>;

const mapPlacementRows = (rows: PlacementRow[]) => rows.map(mapPlacement);

const mapMoa = (
  row: {
    agreementReference: string | null;
    coveredFrom: Date;
    coveredProgramId: bigint | null;
    coveredUntil: Date | null;
    coveredWorkplace: string | null;
    createdAt: Date;
    documentId: bigint | null;
    isActive: boolean;
    notes: string | null;
    notarized: boolean;
    placementId: bigint;
    slug: string;
    verifiedAt: Date;
    verifiedById: bigint;
  },
  documentSlug: string | null
) =>
  ({
    agreementReference: row.agreementReference,
    coveredFrom: dateKeyOf(row.coveredFrom) ?? "",
    coveredProgramId: idOf(row.coveredProgramId),
    coveredUntil: dateKeyOf(row.coveredUntil),
    coveredWorkplace: row.coveredWorkplace,
    createdAt: row.createdAt.toISOString(),
    documentId: documentSlug,
    isActive: row.isActive,
    notes: row.notes,
    notarized: row.notarized,
    placementId: String(row.placementId),
    slug: row.slug,
    verifiedAt: row.verifiedAt.toISOString(),
    verifiedById: String(row.verifiedById),
    verifiedByName: null,
  }) satisfies MoaCoverageRow;

const mapSharedMoa = (
  row: {
    agreementReference: string | null;
    coveredFrom: Date;
    coveredProgramId: bigint | null;
    coveredUntil: Date | null;
    coveredWorkplace: string | null;
    createdAt: Date;
    documentId: bigint | null;
    isActive: boolean;
    notes: string | null;
    notarized: boolean;
    placement: { company: { registeredName: string } };
    slug: string;
    verifiedAt: Date;
    verifiedById: bigint;
  },
  documentSlug: string | null,
  verifiedByName: string | null
) =>
  ({
    agreementReference: row.agreementReference ?? "",
    companyName: row.placement.company.registeredName,
    coveredFrom: dateKeyOf(row.coveredFrom) ?? "",
    coveredProgramId: idOf(row.coveredProgramId),
    coveredUntil: dateKeyOf(row.coveredUntil),
    coveredWorkplace: row.coveredWorkplace,
    createdAt: row.createdAt.toISOString(),
    documentId: documentSlug,
    isActive: row.isActive,
    notes: row.notes,
    notarized: row.notarized,
    slug: row.slug,
    status: row.isActive ? "active" : "inactive",
    verifiedAt: row.verifiedAt.toISOString(),
    verifiedById: String(row.verifiedById),
    verifiedByName,
  }) satisfies SharedMoaCoverageRow;

const mapHold = (row: {
  createdAt: Date;
  createdById: bigint;
  endsOn: Date | null;
  placementId: bigint;
  reason: string;
  releaseReason: string | null;
  releasedAt: Date | null;
  releasedById: bigint | null;
  slug: string;
  source: string;
  startsOn: Date;
  status: string;
}) =>
  ({
    createdAt: row.createdAt.toISOString(),
    createdById: String(row.createdById),
    createdByName: null,
    endsOn: dateKeyOf(row.endsOn),
    placementId: String(row.placementId),
    reason: row.reason,
    releaseReason: row.releaseReason,
    releasedAt: isoOf(row.releasedAt),
    releasedById: idOf(row.releasedById),
    slug: row.slug,
    source: row.source === "company" ? "company" : "school",
    startsOn: dateKeyOf(row.startsOn) ?? "",
    status: row.status === "released" ? "released" : "active",
  }) satisfies PlacementHoldRow;

const authorizationStatusOf = (status: string) => {
  const statuses = ["approved", "denied", "pending"] as const;

  return statuses.find((candidate) => candidate === status) ?? "pending";
};

const mapOvertime = (
  row: {
    conditions: string | null;
    coveredFrom: Date;
    coveredUntil: Date | null;
    createdAt: Date;
    decidedAt: Date | null;
    decidedById: bigint | null;
    documentId: bigint;
    maxMinutes: number | null;
    placementId: bigint;
    slug: string;
    status: string;
    studentId: bigint;
    submittedAt: Date;
  },
  documentId: string
) =>
  ({
    conditions: row.conditions,
    coveredFrom: dateKeyOf(row.coveredFrom) ?? "",
    coveredUntil: dateKeyOf(row.coveredUntil),
    createdAt: row.createdAt.toISOString(),
    decidedAt: isoOf(row.decidedAt),
    decidedById: idOf(row.decidedById),
    decidedByName: null,
    decisionReason: row.status === "denied" ? null : null,
    documentFileName: null,
    documentId,
    id: String(row.documentId),
    maxMinutes: row.maxMinutes,
    placementId: String(row.placementId),
    slug: row.slug,
    status: authorizationStatusOf(row.status),
    studentId: String(row.studentId),
    submittedAt: row.submittedAt.toISOString(),
  }) satisfies OvertimeAuthorizationRow;

const requirementScopeWhere = (input: {
  programId: bigint;
  sectionId: bigint | null;
  termId: bigint | null;
  yearLevel: number | null;
}) =>
  ({
    AND: [
      {
        isCurrent: true,
        isRequired: true,
        stage: "pre_deployment",
        status: "active",
      },
      input.termId === null
        ? { scopeTermId: null }
        : { OR: [{ scopeTermId: null }, { scopeTermId: input.termId }] },
      { OR: [{ scopeProgramId: null }, { scopeProgramId: input.programId }] },
      input.yearLevel === null
        ? { scopeYearLevel: null }
        : {
            OR: [{ scopeYearLevel: null }, { scopeYearLevel: input.yearLevel }],
          },
      input.sectionId === null
        ? { scopeSectionId: null }
        : {
            OR: [{ scopeSectionId: null }, { scopeSectionId: input.sectionId }],
          },
    ],
  }) satisfies Prisma.RequirementWhereInput;

const requirementSubmissionSatisfied = (
  requirement: { submissionMode: string },
  submission: {
    approvedVersionId: bigint | null;
    physicalReceivedAt: Date | null;
    status: string;
  }
) => {
  if (submission.status === "waived") {
    return true;
  }

  return submissionRequirementSatisfied({
    digitalApproved:
      submission.status === "approved" && submission.approvedVersionId !== null,
    mode: requirementSubmissionModeOf(requirement.submissionMode),
    physicalReceived: submission.physicalReceivedAt !== null,
  });
};

const initialRequirementsClearedFor = async (
  db: Database,
  placement: WorkPlacementContext
) => {
  const programId = toBigIntId(placement.programId);
  const termId = toBigIntId(placement.termId ?? "");

  const sectionId =
    placement.sectionId === null ? null : toBigIntId(placement.sectionId);

  const { yearLevel } = placement;

  if (programId === null) {
    return true;
  }

  const requirements = await db.requirement.findMany({
    select: {
      id: true,
      isRequired: true,
      submissionMode: true,
    },
    where: requirementScopeWhere({
      programId,
      sectionId,
      termId,
      yearLevel,
    }),
  });

  if (requirements.length === 0) {
    return true;
  }

  const placementId = toBigIntId(placement.placementId);
  const studentId = toBigIntId(placement.studentId);

  if (placementId === null || studentId === null) {
    return false;
  }

  const submissions = await db.documentSubmission.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      approvedVersionId: true,
      physicalReceivedAt: true,
      requirementId: true,
      status: true,
    },
    where: {
      placementId,
      requirementId: { in: requirements.map((requirement) => requirement.id) },
      studentId,
    },
  });

  const latestByRequirement = new Map<bigint, (typeof submissions)[number]>();

  for (const submission of submissions) {
    if (!latestByRequirement.has(submission.requirementId)) {
      latestByRequirement.set(submission.requirementId, submission);
    }
  }

  for (const requirement of requirements) {
    const submission = latestByRequirement.get(requirement.id);

    if (
      submission === undefined ||
      !requirementSubmissionSatisfied(requirement, submission)
    ) {
      return false;
    }
  }

  return true;
};

const readCreditFactsImpl = async (
  db: Database,
  placement: WorkPlacementContext
) => {
  const placementId = requiredId(placement.placementId);

  if (placementId === null) {
    throw ojtRecordsValidationError("placement_record_missing");
  }

  const [timeRows, authorizations, initialRequirementsCleared] =
    await Promise.all([
      db.timeRecord.findMany({
        orderBy: [{ workDate: "asc" }, { timeIn: "asc" }],
        select: {
          renderedMinutes: true,
          status: true,
          workDate: true,
        },
        where: { placementId },
      }),
      db.overtimeAuthorization.findMany({
        orderBy: [{ coveredFrom: "asc" }, { id: "asc" }],
        select: {
          coveredFrom: true,
          coveredUntil: true,
          id: true,
          maxMinutes: true,
          status: true,
        },
        where: { placementId },
      }),
      initialRequirementsClearedFor(db, placement),
    ]);

  let approvedMinutesTotal = 0;

  for (const row of timeRows) {
    if (row.status === "approved") {
      approvedMinutesTotal += Math.max(0, row.renderedMinutes ?? 0);
    }
  }

  return {
    approvedMinutesTotal,
    carryOverMinutes: placement.carryOverMinutes,
    creditCeilingMinutes:
      placement.creditCeilingHoursSnapshot === null
        ? null
        : placement.creditCeilingHoursSnapshot * 60,
    initialRequirementsCleared,
    overtimeAuthorizations: authorizations.map((row) => ({
      coveredFrom: dateKeyOf(row.coveredFrom) ?? "",
      coveredUntil: dateKeyOf(row.coveredUntil),
      id: String(row.id),
      maxMinutes: row.maxMinutes,
      status: authorizationStatusOf(row.status),
    })),
    pefThresholdMinutes:
      placement.pefThresholdHoursSnapshot === null
        ? null
        : placement.pefThresholdHoursSnapshot * 60,
    targetMinutes:
      placement.requiredHoursSnapshot > 0
        ? placement.requiredHoursSnapshot * 60
        : null,
    timeRecords: timeRows.map((row) => ({
      renderedMinutes: Math.max(0, row.renderedMinutes ?? 0),
      status: row.status,
      workDate: dateKeyOf(row.workDate) ?? "",
    })),
  };
};

const overtimeFileProblem = (
  file: { scanStatus: string; uploadedById: bigint | null } | null,
  studentId: bigint
) => {
  if (file === null) {
    return ojtRecordsValidationError("file_choose_again");
  }

  if (file.uploadedById !== studentId) {
    return ojtRecordsValidationError("file_not_owned");
  }

  if (file.scanStatus === "infected") {
    return ojtRecordsValidationError("file_infected_scan");
  }

  if (file.scanStatus !== "clean") {
    return ojtRecordsConflictError("file_not_ready_review");
  }

  return null;
};

const buildPrismaWorkRecordsRepository = (db: Database) => {
  const findPlacement = async (where: Prisma.PlacementWhereInput) => {
    const row = await db.placement.findFirst({
      select: placementSelect,
      where,
    });

    return row === null ? null : mapPlacement(row);
  };

  const readFileSlug = async (id: bigint | null) => {
    if (id === null) {
      return null;
    }

    const file = await db.file.findUnique({
      select: { slug: true },
      where: { id },
    });

    return file?.slug ?? null;
  };

  return {
    createHold: (input: CreateHoldInput) =>
      Effect.gen(function* createHoldEffect() {
        const placementId = requiredId(input.placementId);
        const createdById = requiredId(input.createdById);

        if (placementId === null || createdById === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        const row = yield* run(
          "create_hold",
          async () =>
            await db.placementHold.create({
              data: {
                createdById,
                endsOn:
                  input.endsOn === null
                    ? null
                    : new Date(`${input.endsOn}T00:00:00.000Z`),
                placementId,
                reason: input.reason,
                slug: randomUUID(),
                source: input.source,
                startsOn: new Date(`${input.startsOn}T00:00:00.000Z`),
              },
              select: {
                createdAt: true,
                createdById: true,
                endsOn: true,
                placementId: true,
                reason: true,
                releaseReason: true,
                releasedAt: true,
                releasedById: true,
                slug: true,
                source: true,
                startsOn: true,
                status: true,
              },
            })
        );

        return mapHold(row);
      }),

    createMoaCoverage: (input: CreateMoaCoverageInput) =>
      Effect.gen(function* createMoaCoverageEffect() {
        const placementId = requiredId(input.placementId);
        const verifiedById = requiredId(input.verifiedById);

        if (placementId === null || verifiedById === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        let documentId: bigint | null = null;

        if (input.documentId !== null) {
          const file = yield* run(
            "create_moa_coverage",
            async () =>
              await db.file.findUnique({
                select: { id: true },
                where: { slug: input.documentId ?? "" },
              })
          );

          if (file === null) {
            return yield* ojtRecordsValidationError("file_choose_again");
          }

          documentId = file.id;
        }

        const row = yield* run(
          "create_moa_coverage",
          async () =>
            await db.placementMoaCoverage.create({
              data: {
                agreementReference: input.agreementReference,
                coveredFrom: new Date(`${input.coveredFrom}T00:00:00.000Z`),
                coveredProgramId:
                  input.coveredProgramId === null
                    ? null
                    : toBigIntId(input.coveredProgramId),
                coveredUntil:
                  input.coveredUntil === null
                    ? null
                    : new Date(`${input.coveredUntil}T00:00:00.000Z`),
                coveredWorkplace: input.coveredWorkplace,
                documentId,
                notarized: input.notarized,
                notes: input.notes,
                placementId,
                slug: randomUUID(),
                verifiedAt: new Date(),
                verifiedById,
              },
              select: {
                agreementReference: true,
                coveredFrom: true,
                coveredProgramId: true,
                coveredUntil: true,
                coveredWorkplace: true,
                createdAt: true,
                documentId: true,
                isActive: true,
                notes: true,
                notarized: true,
                placementId: true,
                slug: true,
                verifiedAt: true,
                verifiedById: true,
              },
            })
        );

        return mapMoa(row, input.documentId);
      }),

    createOvertimeAuthorization: (input: CreateOvertimeAuthorizationInput) =>
      Effect.gen(function* createOvertimeEffect() {
        const placementId = requiredId(input.placementId);
        const studentId = requiredId(input.studentId);

        if (placementId === null || studentId === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        const fileSlug = input.documentId;

        const file = yield* run(
          "create_overtime_authorization",
          async () =>
            await db.file.findUnique({
              select: {
                id: true,
                scanStatus: true,
                slug: true,
                uploadedById: true,
              },
              where: { slug: fileSlug },
            })
        );

        if (file === null) {
          return yield* ojtRecordsValidationError("file_choose_again");
        }

        const fileProblem = overtimeFileProblem(file, studentId);

        if (fileProblem !== null) {
          return yield* fileProblem;
        }

        const row = yield* run(
          "create_overtime_authorization",
          async () =>
            await db.overtimeAuthorization.create({
              data: {
                conditions: input.conditions,
                coveredFrom: new Date(`${input.coveredFrom}T00:00:00.000Z`),
                coveredUntil:
                  input.coveredUntil === null
                    ? null
                    : new Date(`${input.coveredUntil}T00:00:00.000Z`),
                documentId: file.id,
                maxMinutes: input.maxMinutes,
                placementId,
                slug: randomUUID(),
                status: "pending",
                studentId,
              },
              select: {
                conditions: true,
                coveredFrom: true,
                coveredUntil: true,
                createdAt: true,
                decidedAt: true,
                decidedById: true,
                documentId: true,
                maxMinutes: true,
                placementId: true,
                slug: true,
                status: true,
                studentId: true,
                submittedAt: true,
              },
            })
        );

        return mapOvertime(row, file.slug);
      }),

    decideOvertimeAuthorization: (input: DecideOvertimeAuthorizationInput) =>
      Effect.gen(function* decideOvertimeEffect() {
        const decidedById = requiredId(input.decidedById);

        if (decidedById === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        const existing = yield* run(
          "decide_overtime_authorization",
          async () =>
            await db.overtimeAuthorization.findUnique({
              select: {
                id: true,
                placement: { select: { adviserId: true } },
                status: true,
              },
              where: { slug: input.slug },
            })
        );

        if (existing === null || existing.placement.adviserId !== decidedById) {
          return yield* ojtRecordsNotFoundError("placement");
        }

        if (existing.status !== "pending") {
          return yield* ojtRecordsConflictError("overtime_not_pending", {
            status: existing.status,
          });
        }

        const row = yield* run(
          "decide_overtime_authorization",
          async () =>
            await db.overtimeAuthorization.update({
              data: {
                decidedAt: new Date(),
                decidedById,
                decisionReason: input.reason,
                status: input.decision === "approve" ? "approved" : "denied",
              },
              select: {
                conditions: true,
                coveredFrom: true,
                coveredUntil: true,
                createdAt: true,
                decidedAt: true,
                decidedById: true,
                documentId: true,
                maxMinutes: true,
                placementId: true,
                slug: true,
                status: true,
                studentId: true,
                submittedAt: true,
              },
              where: { id: existing.id },
            })
        );

        const documentId = yield* run(
          "decide_overtime_authorization",
          async () => {
            const file = await db.file.findUnique({
              select: { slug: true },
              where: { id: row.documentId },
            });

            return file?.slug ?? "";
          }
        );

        const mapped = mapOvertime(row, documentId);

        return { ...mapped, decisionReason: input.reason };
      }),

    listForAdviser: (adviserId: string) =>
      Effect.gen(function* listForAdviserEffect() {
        const parsed = requiredId(adviserId);

        if (parsed === null) {
          return [];
        }

        const rows = yield* run(
          "read_work_records",
          async () =>
            await db.placement.findMany({
              orderBy: [{ confirmedAt: "desc" }, { id: "desc" }],
              select: placementSelect,
              where: { adviserId: parsed },
            })
        );

        return mapPlacementRows(rows);
      }),

    listForRepresentative: (userId: string) =>
      Effect.gen(function* listForRepresentativeEffect() {
        const parsed = requiredId(userId);

        if (parsed === null) {
          return [];
        }

        const rows = yield* run(
          "read_work_records",
          async () =>
            await db.placement.findMany({
              orderBy: [{ confirmedAt: "desc" }, { id: "desc" }],
              select: placementSelect,
              where: {
                company: { archivedAt: null, employerUserId: parsed },
                externalRequestId: null,
                source: "internal",
              },
            })
        );

        return mapPlacementRows(rows);
      }),

    listForStudent: (studentId: string) =>
      Effect.gen(function* listForStudentEffect() {
        const parsed = requiredId(studentId);

        if (parsed === null) {
          return [];
        }

        const rows = yield* run(
          "read_work_records",
          async () =>
            await db.placement.findMany({
              orderBy: [{ confirmedAt: "desc" }, { id: "desc" }],
              select: placementSelect,
              where: { studentId: parsed },
            })
        );

        return mapPlacementRows(rows);
      }),

    listHolds: (placementId: string) =>
      Effect.gen(function* listHoldsEffect() {
        const parsed = requiredId(placementId);

        if (parsed === null) {
          return [];
        }

        const rows = yield* run(
          "read_work_records",
          async () =>
            await db.placementHold.findMany({
              orderBy: [{ startsOn: "desc" }, { id: "desc" }],
              select: {
                createdAt: true,
                createdById: true,
                endsOn: true,
                placementId: true,
                reason: true,
                releaseReason: true,
                releasedAt: true,
                releasedById: true,
                slug: true,
                source: true,
                startsOn: true,
                status: true,
              },
              where: { placementId: parsed },
            })
        );

        return rows.map(mapHold);
      }),

    listMoaCoverages: (placementId: string) =>
      Effect.gen(function* listMoaCoveragesEffect() {
        const parsed = requiredId(placementId);

        if (parsed === null) {
          return [];
        }

        const rows = yield* run(
          "read_work_records",
          async () =>
            await db.placementMoaCoverage.findMany({
              orderBy: [{ coveredFrom: "desc" }, { id: "desc" }],
              select: {
                agreementReference: true,
                coveredFrom: true,
                coveredProgramId: true,
                coveredUntil: true,
                coveredWorkplace: true,
                createdAt: true,
                documentId: true,
                isActive: true,
                notes: true,
                notarized: true,
                placementId: true,
                slug: true,
                verifiedAt: true,
                verifiedById: true,
              },
              where: { placementId: parsed },
            })
        );

        return yield* Effect.forEach(
          rows,
          (row) =>
            Effect.gen(function* mapMoaEffect() {
              const slug = yield* run(
                "read_work_records",
                async () => await readFileSlug(row.documentId)
              );

              return mapMoa(row, slug);
            }),
          { concurrency: 1 }
        );
      }),

    listSharedMoaCoverages: (input: { agreementReference: string | null }) =>
      Effect.gen(function* listSharedMoaCoveragesEffect() {
        const rows = yield* run(
          "read_work_records",
          async () =>
            await db.placementMoaCoverage.findMany({
              orderBy: [{ agreementReference: "asc" }, { coveredFrom: "desc" }],
              select: {
                agreementReference: true,
                coveredFrom: true,
                coveredProgramId: true,
                coveredUntil: true,
                coveredWorkplace: true,
                createdAt: true,
                documentId: true,
                isActive: true,
                notes: true,
                notarized: true,
                placement: {
                  select: {
                    company: { select: { registeredName: true } },
                  },
                },
                slug: true,
                verifiedAt: true,
                verifiedById: true,
              },
              where: {
                agreementReference:
                  input.agreementReference === null
                    ? { not: null }
                    : {
                        contains: input.agreementReference,
                        mode: "insensitive",
                      },
              },
            })
        );

        const reviewerIds = rows.map((row) => row.verifiedById);

        const reviewers =
          reviewerIds.length === 0
            ? []
            : yield* run(
                "read_work_records",
                async () =>
                  await db.user.findMany({
                    select: { id: true, name: true },
                    where: { id: { in: reviewerIds } },
                  })
              );

        const namesById = new Map(
          reviewers.map((user) => [String(user.id), user.name])
        );

        return yield* Effect.forEach(
          rows,
          (row) =>
            Effect.gen(function* mapSharedMoaEffect() {
              const documentId = yield* run(
                "read_work_records",
                async () => await readFileSlug(row.documentId)
              );

              return mapSharedMoa(
                row,
                documentId,
                namesById.get(String(row.verifiedById)) ?? null
              );
            }),
          { concurrency: 1 }
        );
      }),

    listOvertimeAuthorizations: (placementId: string) =>
      Effect.gen(function* listOvertimeEffect() {
        const parsed = requiredId(placementId);

        if (parsed === null) {
          return [];
        }

        const rows = yield* run(
          "read_work_records",
          async () =>
            await db.overtimeAuthorization.findMany({
              orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
              select: {
                conditions: true,
                coveredFrom: true,
                coveredUntil: true,
                createdAt: true,
                decidedAt: true,
                decidedById: true,
                documentId: true,
                maxMinutes: true,
                placementId: true,
                slug: true,
                status: true,
                studentId: true,
                submittedAt: true,
              },
              where: { placementId: parsed },
            })
        );

        return yield* Effect.forEach(
          rows,
          (row) =>
            Effect.gen(function* mapOvertimeEffect() {
              const slug = yield* run("read_work_records", async () => {
                const file = await db.file.findUnique({
                  select: { slug: true },
                  where: { id: row.documentId },
                });

                return file?.slug ?? "";
              });

              return mapOvertime(row, slug);
            }),
          { concurrency: 1 }
        );
      }),

    readCreditFacts: (placement: WorkPlacementContext) =>
      run(
        "read_work_records",
        async () => await readCreditFactsImpl(db, placement)
      ),

    readLedgerFacts: (placement: WorkPlacementContext) =>
      run("read_work_records", async () => {
        const row = await db.placement.findUnique({
          select: {
            adviser: { select: { name: true } },
            company: { select: { registeredName: true } },
            officialStartDate: true,
            positionTitle: true,
            program: { select: { abbreviation: true, name: true } },
            schedule: true,
            section: { select: { generatedName: true } },
            student: {
              select: {
                name: true,
                studentProfile: { select: { studentId: true } },
              },
            },
            supervisorName: true,
          },
          where: { id: requiredId(placement.placementId) ?? -1n },
        });

        if (row === null) {
          throw ojtRecordsNotFoundError("placement");
        }

        return {
          adviserName: row.adviser?.name ?? null,
          companyName: row.company.registeredName,
          officialStartDate: dateKeyOf(row.officialStartDate),
          positionTitle: row.positionTitle,
          programCode: row.program.abbreviation,
          programName: row.program.name,
          schedule: row.schedule,
          sectionName: row.section?.generatedName ?? null,
          semesterEndDate: placement.semesterEndDate,
          studentId: placement.studentId,
          studentName: row.student.name,
          studentNumber: row.student.studentProfile?.studentId ?? null,
          supervisorName: row.supervisorName,
        } satisfies LedgerPlacementFacts;
      }),

    releaseCreditOnce: (input: { now: Date; placementId: string }) =>
      Effect.gen(function* releaseCreditOnceEffect() {
        const placementId = requiredId(input.placementId);

        if (placementId === null) {
          return false;
        }

        const updated = yield* run(
          "save_report_decision",
          async () =>
            await db.placement.updateMany({
              data: { creditReleasedAt: input.now },
              where: { creditReleasedAt: null, id: placementId },
            })
        );

        return updated.count === 1;
      }),

    readPlacementBySlug: (slug: string) =>
      run("read_work_records", async () => await findPlacement({ slug })),

    readRepresentativePlacementBySlug: (userId: string, slug: string) =>
      Effect.gen(function* readRepEffect() {
        const parsed = requiredId(userId);

        if (parsed === null) {
          return null;
        }

        return yield* run(
          "read_work_records",
          async () =>
            await findPlacement({
              company: { archivedAt: null, employerUserId: parsed },
              externalRequestId: null,
              slug,
              source: "internal",
            })
        );
      }),

    releaseHold: (input: ReleaseHoldInput) =>
      Effect.gen(function* releaseHoldEffect() {
        const placementId = requiredId(input.placementId);
        const releasedById = requiredId(input.releasedById);

        if (placementId === null || releasedById === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        const existing = yield* run(
          "release_hold",
          async () =>
            await db.placementHold.findFirst({
              select: { id: true, status: true },
              where: {
                placementId,
                slug: input.holdSlug,
              },
            })
        );

        if (existing === null) {
          return yield* ojtRecordsNotFoundError("placement");
        }

        if (existing.status === "released") {
          return yield* ojtRecordsConflictError("hold_not_found", {
            status: existing.status,
          });
        }

        const row = yield* run(
          "release_hold",
          async () =>
            await db.placementHold.update({
              data: {
                releaseReason: input.reason,
                releasedAt: new Date(),
                releasedById,
                status: "released",
              },
              select: {
                createdAt: true,
                createdById: true,
                endsOn: true,
                placementId: true,
                reason: true,
                releaseReason: true,
                releasedAt: true,
                releasedById: true,
                slug: true,
                source: true,
                startsOn: true,
                status: true,
              },
              where: { id: existing.id },
            })
        );

        return mapHold(row);
      }),
  };
};

export const createPrismaWorkRecordsRepository = () =>
  repositoryOnActiveDatabase(buildPrismaWorkRecordsRepository);
