import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import { Prisma } from "@catalyst-v2/db/generated";
import type { OjtRecordsDatabaseReason } from "@core/modules/ojt-records/application/errors/database";
import {
  ojtRecordsConflictError,
  ojtRecordsDatabaseError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "@core/modules/ojt-records/application/ojt-records-errors";
import type {
  CreateHoldInput,
  CreateHoldResult,
  CreateMoaCoverageInput,
  CreateMoaProposalInput,
  CreateOvertimeAuthorizationInput,
  CreateOvertimeAuthorizationResult,
  DecideOvertimeAuthorizationInput,
  LedgerDepartmentPeriod,
  LedgerPlacementFacts,
  MoaCoverageRow,
  MoaProposalRow,
  OvertimeAuthorizationRow,
  PefEntry,
  PlacementCreditFactRow,
  PlacementHoldRow,
  ReleaseHoldInput,
  ReviewMoaProposalInput,
  SaveLedgerInput,
  SharedMoaCoverageRow,
  StoredPlacementLedger,
  WorkPlacementContext,
} from "@core/modules/ojt-records/application/ports/work-records-repository";
import { manilaDateOnly } from "@core/modules/ojt-records/domain/time-calendar";
import {
  moaCoveredAtPlacementStart,
  moaCoverageValidOn,
} from "@core/modules/ojt-records/domain/work-eligibility";
import type { MoaCoverageFact } from "@core/modules/ojt-records/domain/work-eligibility";
import { readInitialRequirementsClearance } from "@core/modules/requirements/requirements.public";
import { toBigIntId } from "@core/shared/keys";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { DateTime, Effect, Option, Result, Schema } from "effect";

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

const normalizeWorkplace = (value: string | null | undefined) =>
  (value ?? "").trim().toLowerCase().replaceAll(/\s+/gu, " ");

const workplaceScopeOf = (placement: WorkPlacementContext) =>
  placement.branchName ?? placement.companyName;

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
  dailyLimitMinutesSnapshot: number;
  pefUnlockedAt: Date | null;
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
    dailyLimitMinutesSnapshot: row.dailyLimitMinutesSnapshot,
    pefAttained: row.pefUnlockedAt !== null,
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
  dailyLimitMinutesSnapshot: true,
  pefUnlockedAt: true,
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

const moaCoverageSelect = {
  agreementReference: true,
  companyId: true,
  coveredFrom: true,
  coveredProgramId: true,
  coveredUntil: true,
  coveredWorkplace: true,
  createdAt: true,
  document: { select: { slug: true } },
  isActive: true,
  notes: true,
  notarized: true,
  placementId: true,
  proposalId: true,
  sharedAgreementId: true,
  slug: true,
  verifiedAt: true,
  verifiedById: true,
  verifiedBy: { select: { name: true } },
} as const;

type MoaCoverageSelectRow = Prisma.PlacementMoaCoverageGetPayload<{
  select: typeof moaCoverageSelect;
}>;

const mapMoa = (row: MoaCoverageSelectRow) =>
  ({
    agreementReference: row.agreementReference,
    companyId: String(row.companyId),
    coveredFrom: dateKeyOf(row.coveredFrom) ?? "",
    coveredProgramId: idOf(row.coveredProgramId),
    coveredUntil: dateKeyOf(row.coveredUntil),
    coveredWorkplace: row.coveredWorkplace,
    createdAt: row.createdAt.toISOString(),
    documentId: row.document?.slug ?? null,
    isActive: row.isActive,
    notes: row.notes,
    notarized: row.notarized,
    placementId: String(row.placementId),
    proposalId: idOf(row.proposalId),
    sharedAgreementId: idOf(row.sharedAgreementId),
    slug: row.slug,
    verifiedAt: row.verifiedAt.toISOString(),
    verifiedById: String(row.verifiedById),
    verifiedByName: row.verifiedBy?.name ?? null,
  }) satisfies MoaCoverageRow;

const sharedMoaCoverageSelect = {
  ...moaCoverageSelect,
  placement: {
    select: {
      company: { select: { registeredName: true } },
    },
  },
} as const;

type SharedMoaCoverageSelectRow = Prisma.PlacementMoaCoverageGetPayload<{
  select: typeof sharedMoaCoverageSelect;
}>;

const mapSharedMoa = (row: SharedMoaCoverageSelectRow) =>
  ({
    agreementReference: row.agreementReference ?? "",
    companyId: String(row.companyId),
    companyName: row.placement.company.registeredName,
    coveredFrom: dateKeyOf(row.coveredFrom) ?? "",
    coveredProgramId: idOf(row.coveredProgramId),
    coveredUntil: dateKeyOf(row.coveredUntil),
    coveredWorkplace: row.coveredWorkplace,
    createdAt: row.createdAt.toISOString(),
    documentId: row.document?.slug ?? null,
    isActive: row.isActive,
    notes: row.notes,
    notarized: row.notarized,
    proposalId: idOf(row.proposalId),
    sharedAgreementId: idOf(row.sharedAgreementId),
    slug: row.slug,
    status: row.isActive ? "active" : "inactive",
    verifiedAt: row.verifiedAt.toISOString(),
    verifiedById: String(row.verifiedById),
    verifiedByName: row.verifiedBy?.name ?? null,
  }) satisfies SharedMoaCoverageRow;

const holdSelect = {
  createdAt: true,
  createdBy: { select: { name: true } },
  createdById: true,
  endsOn: true,
  idempotencyKey: true,
  placementId: true,
  reason: true,
  releaseReason: true,
  releasedAt: true,
  releasedById: true,
  slug: true,
  source: true,
  startsOn: true,
  status: true,
} as const;

type HoldSelectRow = Prisma.PlacementHoldGetPayload<{
  select: typeof holdSelect;
}>;

const mapHold = (row: HoldSelectRow) =>
  ({
    createdAt: row.createdAt.toISOString(),
    createdById: String(row.createdById),
    createdByName: row.createdBy?.name ?? null,
    endsOn: dateKeyOf(row.endsOn),
    idempotencyKey: row.idempotencyKey,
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

const overtimeSelect = {
  conditions: true,
  coveredFrom: true,
  coveredUntil: true,
  createdAt: true,
  decidedAt: true,
  decidedBy: { select: { name: true } },
  decidedById: true,
  decisionReason: true,
  document: { select: { originalFilename: true, slug: true } },
  documentId: true,
  id: true,
  idempotencyKey: true,
  maxMinutes: true,
  placementId: true,
  slug: true,
  status: true,
  studentId: true,
  submittedAt: true,
} as const;

type OvertimeSelectRow = Prisma.OvertimeAuthorizationGetPayload<{
  select: typeof overtimeSelect;
}>;

const mapOvertime = (row: OvertimeSelectRow) =>
  ({
    conditions: row.conditions,
    coveredFrom: dateKeyOf(row.coveredFrom) ?? "",
    coveredUntil: dateKeyOf(row.coveredUntil),
    createdAt: row.createdAt.toISOString(),
    decidedAt: isoOf(row.decidedAt),
    decidedById: idOf(row.decidedById),
    decidedByName: row.decidedBy?.name ?? null,
    decisionReason: row.decisionReason,
    documentFileName: row.document?.originalFilename ?? null,
    documentId: row.document?.slug ?? "",
    id: String(row.id),
    idempotencyKey: row.idempotencyKey,
    maxMinutes: row.maxMinutes,
    placementId: String(row.placementId),
    slug: row.slug,
    status: authorizationStatusOf(row.status),
    studentId: String(row.studentId),
    submittedAt: row.submittedAt.toISOString(),
  }) satisfies OvertimeAuthorizationRow;

const proposalSelect = {
  agreementReference: true,
  createdAt: true,
  document: { select: { slug: true } },
  id: true,
  kind: true,
  placementId: true,
  reviewReason: true,
  reviewedAt: true,
  reviewedBy: { select: { name: true } },
  reviewedById: true,
  slug: true,
  status: true,
  studentId: true,
  terms: true,
} as const;

type ProposalSelectRow = Prisma.PlacementMoaProposalGetPayload<{
  select: typeof proposalSelect;
}>;

const proposalKinds = ["revision", "company_terms"] as const;
const proposalStatuses = ["submitted", "approved", "rejected"] as const;

const proposalKindOf = (kind: string) =>
  proposalKinds.find((candidate) => candidate === kind) ?? "revision";

const proposalStatusOf = (status: string) =>
  proposalStatuses.find((candidate) => candidate === status) ?? "submitted";

const mapProposal = (row: ProposalSelectRow) =>
  ({
    agreementReference: row.agreementReference,
    createdAt: row.createdAt.toISOString(),
    documentId: row.document?.slug ?? null,
    id: String(row.id),
    kind: proposalKindOf(row.kind),
    placementId: String(row.placementId),
    reviewReason: row.reviewReason,
    reviewedAt: isoOf(row.reviewedAt),
    reviewedById: idOf(row.reviewedById),
    reviewedByName: row.reviewedBy?.name ?? null,
    slug: row.slug,
    status: proposalStatusOf(row.status),
    studentId: String(row.studentId),
    terms: row.terms,
  }) satisfies MoaProposalRow;

const creditCoverageSelect = {
  agreementReference: true,
  coveredFrom: true,
  coveredProgramId: true,
  coveredUntil: true,
  coveredWorkplace: true,
  isActive: true,
  notarized: true,
  placementId: true,
  slug: true,
} as const;

const mapCreditCoverage = (
  row: Prisma.PlacementMoaCoverageGetPayload<{
    select: typeof creditCoverageSelect;
  }>
) =>
  ({
    agreementReference: row.agreementReference,
    coveredFrom: dateKeyOf(row.coveredFrom) ?? "",
    coveredProgramId: idOf(row.coveredProgramId),
    coveredUntil: dateKeyOf(row.coveredUntil),
    coveredWorkplace: row.coveredWorkplace,
    isActive: row.isActive,
    notarized: row.notarized,
    slug: row.slug,
  }) satisfies MoaCoverageFact;

const uploadedFileProblem = (
  file: { scanStatus: string; uploadedById: bigint | null } | null,
  uploaderId: bigint
) => {
  if (file === null) {
    return ojtRecordsValidationError("file_choose_again");
  }

  if (file.uploadedById !== uploaderId) {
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

const adviserScopeWhere = (input: {
  programId: bigint | null;
  sectionId: bigint | null;
  termId: bigint | null;
}) => {
  const ors: Prisma.AdviserAssignmentWhereInput[] = [];

  if (input.programId !== null && input.termId !== null) {
    ors.push({
      programId: input.programId,
      sectionId: null,
      termId: input.termId,
    });
  }

  if (input.sectionId !== null) {
    ors.push({ sectionId: input.sectionId });
  }

  return ors;
};

const termPlacementWhere = (termId: bigint) =>
  ({
    OR: [{ enrollment: { termId } }, { section: { termId } }],
  }) satisfies Prisma.PlacementWhereInput;

const assignmentPlacementScopes = (
  assignments: readonly {
    programId: bigint | null;
    sectionId: bigint | null;
    termId: bigint;
  }[]
) => {
  const scopes: Prisma.PlacementWhereInput[] = [];

  for (const assignment of assignments) {
    if (assignment.sectionId !== null) {
      scopes.push({ sectionId: assignment.sectionId });
      continue;
    }

    const termWhere = termPlacementWhere(assignment.termId);

    if (assignment.programId === null) {
      scopes.push(termWhere);
      continue;
    }

    scopes.push({ ...termWhere, programId: assignment.programId });
  }

  return scopes;
};

const departmentPeriodJsonSchema = Schema.Struct({
  department: Schema.String,
  endedOn: Schema.optional(Schema.NullOr(Schema.String)),
  notes: Schema.optional(Schema.NullOr(Schema.String)),
  startedOn: Schema.String,
});

const departmentPeriodsJsonSchema = Schema.Array(departmentPeriodJsonSchema);
const privateDetailsJsonSchema = Schema.NullOr(Schema.String);

const parseDepartmentPeriods = (value: Prisma.JsonValue) => {
  const decoded = Schema.decodeUnknownOption(departmentPeriodsJsonSchema)(
    value
  );

  return Option.match(decoded, {
    onNone: () => [],
    onSome: (rows) =>
      rows.map(
        (row) =>
          ({
            department: row.department,
            endedOn: row.endedOn ?? null,
            notes: row.notes ?? null,
            startedOn: row.startedOn,
          }) satisfies LedgerDepartmentPeriod
      ),
  });
};

const parsePrivateDetails = (value: Prisma.JsonValue | null) =>
  Option.getOrNull(Schema.decodeUnknownOption(privateDetailsJsonSchema)(value));

const holdMatchesInput = (
  row: HoldSelectRow,
  input: CreateHoldInput,
  placementId: bigint,
  createdById: bigint
) =>
  row.placementId === placementId &&
  row.createdById === createdById &&
  dateKeyOf(row.startsOn) === input.startsOn &&
  dateKeyOf(row.endsOn) === input.endsOn &&
  row.source === input.source &&
  row.reason === input.reason;

const overtimeMatchesInput = (
  row: OvertimeSelectRow,
  input: CreateOvertimeAuthorizationInput,
  placementId: bigint,
  studentId: bigint,
  documentId: bigint
) =>
  row.placementId === placementId &&
  row.studentId === studentId &&
  row.documentId === documentId &&
  dateKeyOf(row.coveredFrom) === input.coveredFrom &&
  dateKeyOf(row.coveredUntil) === input.coveredUntil &&
  row.maxMinutes === input.maxMinutes &&
  row.conditions === (input.conditions ?? null);

const idempotencyConflict = (status: string) =>
  ojtRecordsConflictError("recording_blocked", { status });

const resolveOwnedFileId = (
  db: Database,
  input: {
    documentId: string;
    reason: OjtRecordsDatabaseReason;
    uploaderId: bigint;
  }
) =>
  Effect.gen(function* resolveOwnedFileIdEffect() {
    const file = yield* run(
      input.reason,
      async () =>
        await db.file.findUnique({
          select: {
            id: true,
            scanStatus: true,
            uploadedById: true,
          },
          where: { slug: input.documentId },
        })
    );

    const problem = uploadedFileProblem(file, input.uploaderId);

    if (problem !== null) {
      return yield* problem;
    }

    if (file === null) {
      return yield* ojtRecordsValidationError("file_choose_again");
    }

    return file.id;
  });

const replayHoldIfPresent = (
  db: Database,
  input: CreateHoldInput,
  placementId: bigint,
  createdById: bigint
) =>
  Effect.gen(function* replayHoldIfPresentEffect() {
    const { idempotencyKey } = input;

    if (idempotencyKey === null) {
      return null;
    }

    const existing = yield* run(
      "create_hold",
      async () =>
        await db.placementHold.findUnique({
          select: holdSelect,
          where: { idempotencyKey },
        })
    );

    if (existing === null) {
      return null;
    }

    if (!holdMatchesInput(existing, input, placementId, createdById)) {
      return yield* idempotencyConflict("idempotency_key_reused");
    }

    return {
      created: false,
      row: mapHold(existing),
    } satisfies CreateHoldResult;
  });

const replayOvertimeIfPresent = (
  db: Database,
  input: CreateOvertimeAuthorizationInput,
  placementId: bigint,
  studentId: bigint,
  documentId: bigint
) =>
  Effect.gen(function* replayOvertimeIfPresentEffect() {
    const { idempotencyKey } = input;

    if (idempotencyKey === null) {
      return null;
    }

    const existing = yield* run(
      "create_overtime_authorization",
      async () =>
        await db.overtimeAuthorization.findUnique({
          select: overtimeSelect,
          where: { idempotencyKey },
        })
    );

    if (existing === null) {
      return null;
    }

    if (
      !overtimeMatchesInput(existing, input, placementId, studentId, documentId)
    ) {
      return yield* idempotencyConflict("idempotency_key_reused");
    }

    return {
      created: false,
      row: mapOvertime(existing),
    } satisfies CreateOvertimeAuthorizationResult;
  });

const createHoldRow = (
  db: Database,
  input: CreateHoldInput,
  placementId: bigint,
  createdById: bigint
) =>
  Effect.gen(function* createHoldRowEffect() {
    const outcome = yield* Effect.result(
      run(
        "create_hold",
        async () =>
          await db.placementHold.create({
            data: {
              createdById,
              endsOn:
                input.endsOn === null
                  ? null
                  : new Date(`${input.endsOn}T00:00:00.000Z`),
              idempotencyKey: input.idempotencyKey,
              placementId,
              reason: input.reason,
              slug: randomUUID(),
              source: input.source,
              startsOn: new Date(`${input.startsOn}T00:00:00.000Z`),
            },
            select: holdSelect,
          })
      )
    );

    if (Result.isSuccess(outcome)) {
      return { created: true, row: mapHold(outcome.success) };
    }

    if (input.idempotencyKey !== null) {
      const replay = yield* replayHoldIfPresent(
        db,
        input,
        placementId,
        createdById
      );

      if (replay !== null) {
        return replay;
      }
    }

    return yield* outcome.failure;
  });

const createOvertimeRow = (
  db: Database,
  input: CreateOvertimeAuthorizationInput,
  placementId: bigint,
  studentId: bigint,
  documentId: bigint
) =>
  Effect.gen(function* createOvertimeRowEffect() {
    const outcome = yield* Effect.result(
      run(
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
              documentId,
              idempotencyKey: input.idempotencyKey,
              maxMinutes: input.maxMinutes,
              placementId,
              slug: randomUUID(),
              status: "pending",
              studentId,
            },
            select: overtimeSelect,
          })
      )
    );

    if (Result.isSuccess(outcome)) {
      return { created: true, row: mapOvertime(outcome.success) };
    }

    if (input.idempotencyKey !== null) {
      const replay = yield* replayOvertimeIfPresent(
        db,
        input,
        placementId,
        studentId,
        documentId
      );

      if (replay !== null) {
        return replay;
      }
    }

    return yield* outcome.failure;
  });

const sharedAgreementMatches = (input: {
  agreement: {
    companyId: bigint;
    coveredProgramId: bigint | null;
    coveredWorkplace: string | null;
    isActive: boolean;
    notarized: boolean;
  };
  companyId: bigint;
  coveredWorkplace: string | null;
  programId: bigint;
}) => {
  if (
    input.agreement.companyId !== input.companyId ||
    !input.agreement.isActive ||
    !input.agreement.notarized
  ) {
    return false;
  }

  if (
    input.agreement.coveredProgramId !== null &&
    input.agreement.coveredProgramId !== input.programId
  ) {
    return false;
  }

  return (
    input.agreement.coveredWorkplace === null ||
    normalizeWorkplace(input.agreement.coveredWorkplace) ===
      normalizeWorkplace(input.coveredWorkplace)
  );
};

const resolveSharedAgreementForCoverage = (
  db: Database,
  input: {
    companyId: bigint;
    coveredWorkplace: string | null;
    lookup: string;
    programId: bigint;
  }
) =>
  Effect.gen(function* resolveSharedAgreementForCoverageEffect() {
    const parsed = toBigIntId(input.lookup);

    const agreement = yield* run(
      "create_moa_coverage",
      async () =>
        await db.moaSharedAgreement.findFirst({
          select: {
            agreementReference: true,
            companyId: true,
            coveredProgramId: true,
            coveredWorkplace: true,
            id: true,
            isActive: true,
            notarized: true,
          },
          where:
            parsed === null
              ? { slug: input.lookup }
              : { OR: [{ id: parsed }, { slug: input.lookup }] },
        })
    );

    if (
      agreement === null ||
      !sharedAgreementMatches({
        agreement,
        companyId: input.companyId,
        coveredWorkplace: input.coveredWorkplace,
        programId: input.programId,
      })
    ) {
      return yield* ojtRecordsConflictError("moa_coverage_invalid", {
        status: "shared_agreement_invalid",
      });
    }

    return {
      agreementReference: agreement.agreementReference,
      id: agreement.id,
    };
  });

const resolveProposalForCoverage = (
  db: Database,
  input: { lookup: string; placementId: bigint }
) =>
  Effect.gen(function* resolveProposalForCoverageEffect() {
    const parsed = toBigIntId(input.lookup);

    const proposal = yield* run(
      "create_moa_coverage",
      async () =>
        await db.placementMoaProposal.findFirst({
          select: {
            agreementReference: true,
            id: true,
            status: true,
          },
          where:
            parsed === null
              ? { placementId: input.placementId, slug: input.lookup }
              : {
                  OR: [{ id: parsed }, { slug: input.lookup }],
                  placementId: input.placementId,
                },
        })
    );

    if (proposal === null || proposal.status !== "approved") {
      return yield* ojtRecordsConflictError("moa_coverage_invalid", {
        status: "proposal_invalid",
      });
    }

    return {
      agreementReference: proposal.agreementReference,
      id: proposal.id,
    };
  });

const hasCoverageSupport = (input: {
  documentId: string | null;
  proposalId: string | null;
  sharedAgreementId: string | null;
}) =>
  input.documentId !== null ||
  input.sharedAgreementId !== null ||
  input.proposalId !== null;

const resolveMoaCoverageLinks = (
  db: Database,
  input: {
    companyId: bigint;
    coveredWorkplace: string | null;
    documentId: string | null;
    placementId: bigint;
    programId: bigint;
    proposalId: string | null;
    sharedAgreementId: string | null;
    verifiedById: bigint;
  }
) =>
  Effect.gen(function* resolveMoaCoverageLinksEffect() {
    const documentFileId =
      input.documentId === null
        ? null
        : yield* resolveOwnedFileId(db, {
            documentId: input.documentId,
            reason: "create_moa_coverage",
            uploaderId: input.verifiedById,
          });

    const sharedAgreement =
      input.sharedAgreementId === null
        ? null
        : yield* resolveSharedAgreementForCoverage(db, {
            companyId: input.companyId,
            coveredWorkplace: input.coveredWorkplace,
            lookup: input.sharedAgreementId,
            programId: input.programId,
          });

    const proposal =
      input.proposalId === null
        ? null
        : yield* resolveProposalForCoverage(db, {
            lookup: input.proposalId,
            placementId: input.placementId,
          });

    return { documentFileId, proposal, sharedAgreement };
  });

const placementIdsOf = (placements: readonly WorkPlacementContext[]) => {
  const ids: bigint[] = [];

  for (const placement of placements) {
    const placementId = requiredId(placement.placementId);

    if (placementId === null) {
      return null;
    }

    ids.push(placementId);
  }

  return ids;
};

const groupByPlacement = <T extends { placementId: bigint }>(
  rows: readonly T[]
) => {
  const grouped = new Map<string, T[]>();

  for (const row of rows) {
    const key = String(row.placementId);
    const list = grouped.get(key) ?? [];
    list.push(row);
    grouped.set(key, list);
  }

  return grouped;
};

const coverageFactsByPlacement = (
  rows: readonly Prisma.PlacementMoaCoverageGetPayload<{
    select: typeof creditCoverageSelect;
  }>[]
) => {
  const grouped = new Map<string, MoaCoverageFact[]>();

  for (const row of rows) {
    const key = String(row.placementId);
    const list = grouped.get(key) ?? [];
    list.push(mapCreditCoverage(row));
    grouped.set(key, list);
  }

  return grouped;
};

const placementCreditFactOf = (input: {
  authorizations: readonly {
    coveredFrom: Date;
    coveredUntil: Date | null;
    id: bigint;
    maxMinutes: number | null;
    status: string;
  }[];
  clearance: boolean;
  coverages: readonly MoaCoverageFact[];
  dailyLimitMinutes: number;
  placement: WorkPlacementContext;
  timeRows: readonly {
    renderedMinutes: number | null;
    status: string;
    workDate: Date;
  }[];
  today: string;
}) => {
  const scope = {
    programId: input.placement.programId,
    workplace: workplaceScopeOf(input.placement),
  };

  const { officialStartDate } = input.placement;

  const moaCoverageConfirmed =
    officialStartDate === null
      ? input.coverages.some((coverage) =>
          moaCoverageValidOn(coverage, input.today, scope)
        )
      : moaCoveredAtPlacementStart({
          coverages: input.coverages,
          officialStartDate,
          scope,
        });

  const creditCeilingHours = input.placement.creditCeilingHoursSnapshot;
  const pefThresholdHours = input.placement.pefThresholdHoursSnapshot;
  const requiredHours = input.placement.requiredHoursSnapshot;

  return {
    coverages: input.coverages,
    carryOverMinutes: input.placement.carryOverMinutes,
    creditCeilingMinutes:
      creditCeilingHours === null ? null : creditCeilingHours * 60,
    dailyLimitMinutes: input.dailyLimitMinutes,
    initialRequirementsCleared: input.clearance,
    moaCoverageConfirmed,
    overtimeAuthorizations: input.authorizations.map((row) => ({
      coveredFrom: dateKeyOf(row.coveredFrom) ?? "",
      coveredUntil: dateKeyOf(row.coveredUntil),
      id: String(row.id),
      maxMinutes: row.maxMinutes,
      status: authorizationStatusOf(row.status),
    })),
    pefAttained: input.placement.pefAttained === true,
    pefThresholdMinutes:
      pefThresholdHours === null ? null : pefThresholdHours * 60,
    targetMinutes: requiredHours > 0 ? requiredHours * 60 : null,
    timeRecords: input.timeRows.map((row) => ({
      renderedMinutes: Math.max(0, row.renderedMinutes ?? 0),
      status: row.status,
      workDate: dateKeyOf(row.workDate) ?? "",
    })),
  } satisfies PlacementCreditFactRow;
};

const coverageAtStart = (
  date: Date | null,
  m: { notarized: boolean; coveredFrom: Date; coveredUntil: Date | null }
) => {
  if (!date) {
    return "No start date";
  }

  return m.notarized &&
    m.coveredFrom <= date &&
    (!m.coveredUntil || date <= m.coveredUntil)
    ? "Covered"
    : "Not covered";
};

const sectionRestriction = (sectionId: bigint | null) =>
  sectionId === null ? {} : { sectionId };

const yearRestriction = (yearLevel: number | null) =>
  yearLevel === null ? {} : { yearLevel };

const weekStatuses = new Map([
  ["approved", "Verified"],
  ["draft", "Missing"],
]);

const reportWeeks = (
  reports: readonly {
    status: string;
    weekStartDate: Date;
    weekEndDate: Date;
  }[],
  records: readonly { workDate: Date }[]
) => {
  const weeks = new Map<string, string>();

  for (const report of reports) {
    weeks.set(
      report.weekStartDate.toISOString().slice(0, 10),
      weekStatuses.get(report.status) ?? report.status.replaceAll("_", " ")
    );
  }

  for (const { workDate } of records) {
    if (
      !reports.some(
        (r) => r.weekStartDate <= workDate && workDate <= r.weekEndDate
      )
    ) {
      const monday = new Date(workDate);
      monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
      weeks.set(monday.toISOString().slice(0, 10), "Missing");
    }
  }

  return [...weeks.entries()];
};

const buildPrismaWorkRecordsRepository = (db: Database) => {
  const reportAssignments = async (parsed: bigint) =>
    await db.adviserAssignment.findMany({
      where: {
        adviserId: parsed,
        status: "active",
        revokedAt: null,
        programId: { not: null },
        term: { archivedAt: null },
        adviser: { status: "active", role: "adviser", archivedAt: null },
      },
      select: {
        yearLevel: true,
        programId: true,
        termId: true,
        sectionId: true,
      },
    });

  const findPlacement = async (where: Prisma.PlacementWhereInput) => {
    const row = await db.placement.findFirst({
      select: placementSelect,
      where,
    });

    return row === null ? null : mapPlacement(row);
  };

  const hasActiveAssignment = async (input: {
    adviserId: string;
    programId: string;
    sectionId: string | null;
    termId: string | null;
  }) => {
    const adviserId = requiredId(input.adviserId);
    const programId = requiredId(input.programId);

    const sectionId =
      input.sectionId === null ? null : requiredId(input.sectionId);

    const termId = input.termId === null ? null : requiredId(input.termId);

    if (adviserId === null || programId === null) {
      return false;
    }

    if (input.sectionId !== null && sectionId === null) {
      return false;
    }

    if (input.termId !== null && termId === null) {
      return false;
    }

    const ors = adviserScopeWhere({ programId, sectionId, termId });

    if (ors.length === 0) {
      return false;
    }

    const assignment = await db.adviserAssignment.findFirst({
      select: { id: true },
      where: { adviserId, OR: ors, status: "active" },
    });

    return assignment !== null;
  };

  const readCreditFactsForPlacements = (
    placements: readonly WorkPlacementContext[]
  ) =>
    Effect.gen(function* readCreditFactsForPlacementsEffect() {
      if (placements.length === 0) {
        return [];
      }

      const placementIds = placementIdsOf(placements);

      if (placementIds === null) {
        return yield* ojtRecordsValidationError("placement_record_missing");
      }

      const loaded = yield* run("read_work_records", async () => {
        const [timeRows, authorizationRows, coverageRows] = await Promise.all([
          db.timeRecord.findMany({
            orderBy: [{ workDate: "asc" }, { timeIn: "asc" }],
            select: {
              placementId: true,
              renderedMinutes: true,
              status: true,
              workDate: true,
            },
            where: { placementId: { in: placementIds } },
          }),
          db.overtimeAuthorization.findMany({
            orderBy: [{ coveredFrom: "asc" }, { id: "asc" }],
            select: {
              coveredFrom: true,
              coveredUntil: true,
              id: true,
              maxMinutes: true,
              placementId: true,
              status: true,
            },
            where: { placementId: { in: placementIds } },
          }),
          db.placementMoaCoverage.findMany({
            select: creditCoverageSelect,
            where: { placementId: { in: placementIds } },
          }),
        ]);

        return { authorizationRows, coverageRows, timeRows };
      });

      const clearances = yield* readInitialRequirementsClearance(
        placements
      ).pipe(
        Effect.mapError((cause) =>
          ojtRecordsDatabaseError("read_work_records", cause)
        )
      );

      const timeByPlacement = groupByPlacement(loaded.timeRows);
      const overtimeByPlacement = groupByPlacement(loaded.authorizationRows);
      const coverageByPlacement = coverageFactsByPlacement(loaded.coverageRows);
      const today = manilaDateOnly(yield* DateTime.nowAsDate);

      return placements.map((placement, index) =>
        placementCreditFactOf({
          authorizations: overtimeByPlacement.get(placement.placementId) ?? [],
          clearance: clearances[index] ?? false,
          coverages: coverageByPlacement.get(placement.placementId) ?? [],
          dailyLimitMinutes: placement.dailyLimitMinutesSnapshot,
          placement,
          timeRows: timeByPlacement.get(placement.placementId) ?? [],
          today,
        })
      );
    });

  return {
    unplacedStudents: (adviserId: string) =>
      run("read_work_records", async () => {
        const parsed = requiredId(adviserId);

        if (parsed === null) {
          return [];
        }

        const assignments = await reportAssignments(parsed);

        const scopes = assignments.flatMap(
          ({ programId, termId, sectionId, yearLevel }) =>
            programId === null
              ? []
              : [
                  {
                    programId,
                    termId,
                    ...sectionRestriction(sectionId),
                    ...yearRestriction(yearLevel),
                  },
                ]
        );

        const rows = await db.enrollment.findMany({
          where: {
            OR: scopes,
            status: "enrolled",
            student: { role: "student", archivedAt: null },
            placements: { none: {} },
          },
          select: {
            student: { select: { name: true } },
            section: { select: { generatedName: true } },
            term: { select: { name: true } },
            program: { select: { name: true } },
          },
          take: 1001,
          orderBy: { id: "asc" },
        });

        return rows.map((r) => [
          r.student.name,
          r.section?.generatedName ?? "",
          "",
          r.program.name,
          r.term.name,
          "Without placement",
        ]);
      }),
    evaluationRows: (adviserId: string, slugs: readonly string[]) =>
      run("read_work_records", async () => {
        const parsed = requiredId(adviserId);

        if (parsed === null) {
          return [];
        }

        const assignments = await reportAssignments(parsed);

        const scopes = assignments.flatMap(
          ({ programId, termId, sectionId, yearLevel }) => {
            const year = yearRestriction(yearLevel);

            return programId === null
              ? []
              : [
                  {
                    programId,
                    ...sectionRestriction(sectionId),
                    OR: [
                      { enrollment: { termId, programId, ...year } },
                      {
                        enrollmentId: null,
                        section: { termId, programId, ...year },
                      },
                    ],
                  },
                ];
          }
        );

        if (!scopes.length) {
          return [];
        }

        const rows = await db.placement.findMany({
          where: { adviserId: parsed, OR: scopes, slug: { in: [...slugs] } },
          select: {
            slug: true,
            section: {
              select: { generatedName: true, term: { select: { name: true } } },
            },
            enrollment: { select: { term: { select: { name: true } } } },
            officialStartDate: true,
            weeklyReports: {
              select: { status: true, weekStartDate: true, weekEndDate: true },
            },
            timeRecords: {
              where: { status: { notIn: ["voided", "rejected"] } },
              select: { workDate: true },
            },
            moaCoverages: {
              where: { isActive: true },
              select: {
                agreementReference: true,
                coveredFrom: true,
                coveredUntil: true,
                notarized: true,
              },
            },
            pefEvents: {
              orderBy: { id: "desc" },
              take: 1,
              select: { kind: true, score: true },
            },
          },
        });

        return rows.map((row) => ({
          slug: row.slug,
          section: row.section?.generatedName ?? "",
          term: row.enrollment?.term.name ?? row.section?.term.name ?? "",
          weeks: reportWeeks(row.weeklyReports, row.timeRecords),
          agreements: row.moaCoverages.map((m) => [
            m.agreementReference ?? "",
            m.coveredFrom.toISOString().slice(0, 10),
            m.coveredUntil?.toISOString().slice(0, 10) ?? "",
            coverageAtStart(row.officialStartDate, m),
          ]),
          kind: row.pefEvents[0]?.kind ?? null,
          score: row.pefEvents[0]?.score ?? null,
        }));
      }),
    pefAdviserEmail: (adviserId: string) =>
      run("read_work_records", async () => {
        const account = await db.user.findUnique({
          where: { id: BigInt(adviserId), status: "active" },
          select: { email: true },
        });

        return account?.email ?? null;
      }),

    completionFacts: (slugs: readonly string[], today: string) =>
      run("read_work_records", async () => {
        const date = new Date(today);

        const rows = await db.placement.findMany({
          where: { slug: { in: [...slugs] } },
          select: {
            slug: true,
            certificateReceipts: {
              orderBy: { id: "desc" },
              take: 1,
              select: { certifiedHours: true },
            },
            ledgerApprovedAt: true,
            narrativeRecordedAt: true,
            narrativeApprovedAt: true,
            completedAt: true,
            pefEvents: {
              orderBy: { id: "desc" },
              take: 1,
              select: { score: true },
            },
            weeklyReports: {
              select: { status: true, weekStartDate: true, weekEndDate: true },
            },
            timeRecords: {
              where: { status: { notIn: ["voided", "rejected"] } },
              select: { status: true, workDate: true },
            },
            _count: {
              select: {
                holds: {
                  where: {
                    status: "active",
                    OR: [{ endsOn: null }, { endsOn: { gte: date } }],
                  },
                },
                overtimeAuthorizations: { where: { status: "pending" } },
                placementChangeRequestsPlacement: {
                  where: { status: "pending" },
                },
              },
            },
          },
        });

        return rows.map((row) => ({
          slug: row.slug,
          hours: row.certificateReceipts[0]?.certifiedHours ?? null,
          ledger: row.ledgerApprovedAt !== null,
          recorded: row.narrativeRecordedAt,
          approved: row.narrativeApprovedAt !== null,
          completed: row.completedAt,
          score: row.pefEvents[0]?.score ?? null,
          unresolved: Object.values(row._count).some((count) => count > 0),
          wars:
            row.weeklyReports.every((w) => w.status === "approved") &&
            row.timeRecords.every(
              (t) =>
                t.status === "approved" &&
                row.weeklyReports.some(
                  (w) =>
                    w.weekStartDate <= t.workDate && w.weekEndDate >= t.workDate
                )
            ),
        }));
      }),
    finalize: (
      slug: string,
      adviserId: string,
      now: Date,
      date: string | null
    ) =>
      run("confirm_completion", async () => {
        const result = await db.placement.updateMany({
          where: {
            slug,
            adviserId: BigInt(adviserId),
            status: { in: ["active", "pending_completion_review"] },
            completedAt: null,
            ...(date === null
              ? { ledgerApprovedAt: null }
              : { ledgerApprovedAt: { not: null } }),
          },
          data:
            date === null
              ? { ledgerApprovedAt: now }
              : {
                  status: "completed",
                  completedAt: now,
                  officialCompletionDate: new Date(date),
                },
        });

        return result.count === 1;
      }),
    lockCompletion: (slug: string, adviserId: string) =>
      run("confirm_completion", async () => {
        await db.$queryRaw(
          Prisma.sql`SELECT id FROM placements WHERE slug = ${slug} FOR UPDATE`
        );
        await db.$queryRaw(
          Prisma.sql`SELECT id FROM adviser_assignments WHERE adviser_id = ${BigInt(adviserId)} FOR SHARE`
        );
        await db.$executeRaw(Prisma.sql`LOCK TABLE requirements IN SHARE MODE`);
      }),
    lockPef: (slug: string) =>
      run("record_pef", async () => {
        await db.$queryRaw(
          Prisma.sql`SELECT id FROM placements WHERE slug = ${slug} FOR UPDATE`
        );
      }),
    pefHistory: (placementId: string, scanId?: string, scanOffset?: number) =>
      run("read_work_records", async () => {
        const where: Prisma.PefEventWhereInput = {
          placementId: BigInt(placementId),
        };

        if (scanId !== undefined) {
          where.slug = scanId;
        }

        if (scanOffset !== undefined) {
          where.kind = "upload";
        }

        const events = await db.pefEvent.findMany({
          include: { file: { select: { scanStatus: true } } },
          take: scanOffset === undefined ? 1 : 26,
          skip: scanOffset ?? 0,
          where,
          orderBy: { id: "desc" },
        });

        return events.map(
          ({ slug, kind, createdAt, feedback, score, storageKey, file }) => ({
            id: slug,
            kind,
            feedback,
            score,
            storageKey:
              file === null || file.scanStatus === "clean" ? storageKey : null,
            createdAt: createdAt.toISOString(),
          })
        );
      }),
    appendPef: (placementId: string, entry: PefEntry) =>
      run("record_pef", async () => {
        const saved = await db.pefEvent.create({
          data: { ...entry, placementId: BigInt(placementId) },
          select: { slug: true },
        });

        return saved.slug;
      }),
    latestCertificateHours: (placementId: string) =>
      run("read_work_records", async () => {
        const receipt = await db.certificateReceipt.findFirst({
          where: { placementId: BigInt(placementId) },
          orderBy: { id: "desc" },
          select: { certifiedHours: true },
        });

        return receipt?.certifiedHours ?? null;
      }),
    recordCertificate: (input: {
      placementId: string;
      adviserId: string;
      certifiedHours: number;
    }) =>
      run("record_certificate", async () => {
        await db.certificateReceipt.create({
          data: {
            placementId: BigInt(input.placementId),
            adviserId: BigInt(input.adviserId),
            certifiedHours: input.certifiedHours,
          },
        });
      }),
    createHold: (input: CreateHoldInput) =>
      Effect.gen(function* createHoldEffect() {
        const placementId = requiredId(input.placementId);
        const createdById = requiredId(input.createdById);

        if (placementId === null || createdById === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        const replay = yield* replayHoldIfPresent(
          db,
          input,
          placementId,
          createdById
        );

        if (replay !== null) {
          return replay;
        }

        return yield* createHoldRow(db, input, placementId, createdById);
      }),

    createMoaCoverage: (input: CreateMoaCoverageInput) =>
      Effect.gen(function* createMoaCoverageEffect() {
        const placementId = requiredId(input.placementId);
        const verifiedById = requiredId(input.verifiedById);
        const companyId = requiredId(input.companyId);

        if (
          placementId === null ||
          verifiedById === null ||
          companyId === null
        ) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        if (!hasCoverageSupport(input)) {
          return yield* ojtRecordsValidationError(
            "moa_reference_or_document_required"
          );
        }

        const placementRow = yield* run(
          "create_moa_coverage",
          async () =>
            await db.placement.findUnique({
              select: { companyId: true, programId: true },
              where: { id: placementId },
            })
        );

        if (placementRow === null) {
          return yield* ojtRecordsNotFoundError("placement");
        }

        if (placementRow.companyId !== companyId) {
          return yield* ojtRecordsConflictError("moa_coverage_invalid", {
            status: "coverage_company_mismatch",
          });
        }

        const links = yield* resolveMoaCoverageLinks(db, {
          companyId,
          coveredWorkplace: input.coveredWorkplace,
          documentId: input.documentId,
          placementId,
          programId: placementRow.programId,
          proposalId: input.proposalId,
          sharedAgreementId: input.sharedAgreementId,
          verifiedById,
        });

        const row = yield* run(
          "create_moa_coverage",
          async () =>
            await db.placementMoaCoverage.create({
              data: {
                agreementReference:
                  input.agreementReference ??
                  links.sharedAgreement?.agreementReference ??
                  links.proposal?.agreementReference ??
                  null,
                companyId,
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
                documentId: links.documentFileId,
                notarized: input.notarized,
                notes: input.notes,
                placementId,
                proposalId: links.proposal?.id ?? null,
                sharedAgreementId: links.sharedAgreement?.id ?? null,
                slug: randomUUID(),
                verifiedAt: new Date(),
                verifiedById,
              },
              select: moaCoverageSelect,
            })
        );

        return mapMoa(row);
      }),

    createMoaProposal: (input: CreateMoaProposalInput) =>
      Effect.gen(function* createMoaProposalEffect() {
        const placementId = requiredId(input.placementId);
        const studentId = requiredId(input.studentId);

        if (placementId === null || studentId === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        let documentFileId: bigint | null = null;

        if (input.documentId !== null) {
          const file = yield* run(
            "create_moa_coverage",
            async () =>
              await db.file.findUnique({
                select: {
                  id: true,
                  scanStatus: true,
                  uploadedById: true,
                },
                where: { slug: input.documentId ?? "" },
              })
          );

          const problem = uploadedFileProblem(file, studentId);

          if (problem !== null) {
            return yield* problem;
          }

          documentFileId = file?.id ?? null;
        }

        const row = yield* run(
          "create_moa_coverage",
          async () =>
            await db.placementMoaProposal.create({
              data: {
                agreementReference: input.agreementReference,
                documentId: documentFileId,
                kind: input.kind,
                placementId,
                slug: randomUUID(),
                status: "submitted",
                studentId,
                terms: input.terms,
              },
              select: proposalSelect,
            })
        );

        return mapProposal(row);
      }),

    createOvertimeAuthorization: (input: CreateOvertimeAuthorizationInput) =>
      Effect.gen(function* createOvertimeEffect() {
        const placementId = requiredId(input.placementId);
        const studentId = requiredId(input.studentId);

        if (placementId === null || studentId === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        const documentId = yield* resolveOwnedFileId(db, {
          documentId: input.documentId,
          reason: "create_overtime_authorization",
          uploaderId: studentId,
        });

        const replay = yield* replayOvertimeIfPresent(
          db,
          input,
          placementId,
          studentId,
          documentId
        );

        if (replay !== null) {
          return replay;
        }

        return yield* createOvertimeRow(
          db,
          input,
          placementId,
          studentId,
          documentId
        );
      }),

    decideOvertimeAuthorization: (input: DecideOvertimeAuthorizationInput) =>
      Effect.gen(function* decideOvertimeEffect() {
        const decidedById = requiredId(input.decidedById);
        const placementId = requiredId(input.placementId);

        if (decidedById === null || placementId === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        const existing = yield* run(
          "decide_overtime_authorization",
          async () =>
            await db.overtimeAuthorization.findFirst({
              select: {
                id: true,
                placement: { select: { adviserId: true } },
                status: true,
              },
              where: { placementId, slug: input.slug },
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
              select: overtimeSelect,
              where: { id: existing.id },
            })
        );

        return mapOvertime(row);
      }),

    hasActiveAdviserAssignment: (input: {
      adviserId: string;
      programId: string;
      sectionId: string | null;
      termId: string | null;
    }) =>
      run("read_work_records", async () => await hasActiveAssignment(input)),

    listForAdviser: (
      adviserId: string,
      page: { limit: number; offset: number }
    ) =>
      Effect.gen(function* listForAdviserEffect() {
        const parsed = requiredId(adviserId);

        if (parsed === null) {
          return [];
        }

        const assignments = yield* run(
          "read_work_records",
          async () =>
            await db.adviserAssignment.findMany({
              select: { programId: true, sectionId: true, termId: true },
              where: { adviserId: parsed, status: "active" },
            })
        );

        const scopes = assignmentPlacementScopes(assignments);

        if (scopes.length === 0) {
          return [];
        }

        const rows = yield* run(
          "read_work_records",
          async () =>
            await db.placement.findMany({
              orderBy: [{ confirmedAt: "desc" }, { id: "desc" }],
              select: placementSelect,
              skip: page.offset,
              take: page.limit,
              where: { adviserId: parsed, OR: scopes },
            })
        );

        return mapPlacementRows(rows);
      }),

    listForRepresentative: (
      userId: string,
      page: { limit: number; offset: number }
    ) =>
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
              skip: page.offset,
              take: page.limit,
              where: {
                company: { archivedAt: null, employerUserId: parsed },
                externalRequestId: null,
                source: "internal",
              },
            })
        );

        return mapPlacementRows(rows);
      }),

    listHolds: (placementId: string, activeOn?: string) =>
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
              select: holdSelect,
              take: activeOn === undefined ? 200 : 1,
              where:
                activeOn === undefined
                  ? { placementId: parsed }
                  : {
                      placementId: parsed,
                      status: "active",
                      startsOn: { lte: new Date(activeOn) },
                      OR: [
                        { endsOn: null },
                        { endsOn: { gte: new Date(activeOn) } },
                      ],
                    },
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
              select: moaCoverageSelect,
              take: 200,
              where: { placementId: parsed },
            })
        );

        return rows.map(mapMoa);
      }),

    listMoaProposals: (placementId: string) =>
      Effect.gen(function* listMoaProposalsEffect() {
        const parsed = requiredId(placementId);

        if (parsed === null) {
          return [];
        }

        const rows = yield* run(
          "read_work_records",
          async () =>
            await db.placementMoaProposal.findMany({
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              select: proposalSelect,
              take: 100,
              where: { placementId: parsed },
            })
        );

        return rows.map(mapProposal);
      }),

    listSharedMoaCoverages: (input: {
      adviserId: string | null;
      agreementReference: string | null;
      limit: number;
      offset: number;
    }) =>
      Effect.gen(function* listSharedMoaCoveragesEffect() {
        const conditions: Prisma.PlacementMoaCoverageWhereInput[] = [
          {
            agreementReference:
              input.agreementReference === null
                ? { not: null }
                : {
                    contains: input.agreementReference,
                    mode: "insensitive",
                  },
          },
        ];

        if (input.adviserId !== null) {
          const adviserId = requiredId(input.adviserId);

          if (adviserId === null) {
            return [];
          }

          const assignments = yield* run(
            "read_work_records",
            async () =>
              await db.adviserAssignment.findMany({
                select: { programId: true, sectionId: true, termId: true },
                where: { adviserId, status: "active" },
              })
          );

          const scopes = assignmentPlacementScopes(assignments);

          if (scopes.length === 0) {
            return [];
          }

          conditions.push({
            OR: scopes.map((scope) => ({ placement: scope })),
          });
        }

        const rows = yield* run(
          "read_work_records",
          async () =>
            await db.placementMoaCoverage.findMany({
              orderBy: [
                { agreementReference: "asc" },
                { coveredFrom: "desc" },
                { id: "desc" },
              ],
              select: sharedMoaCoverageSelect,
              skip: input.offset,
              take: input.limit,
              where: { AND: conditions },
            })
        );

        return rows.map(mapSharedMoa);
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
              select: overtimeSelect,
              take: 200,
              where: { placementId: parsed },
            })
        );

        return rows.map(mapOvertime);
      }),

    readCreditFacts: (placement: WorkPlacementContext) =>
      Effect.gen(function* readCreditFactsEffect() {
        const [facts] = yield* readCreditFactsForPlacements([placement]);

        if (facts === undefined) {
          return yield* ojtRecordsDatabaseError("read_work_records");
        }

        return facts;
      }),

    readCreditFactsForPlacements: (
      placements: readonly WorkPlacementContext[]
    ) => readCreditFactsForPlacements(placements),

    readLedgerFacts: (placement: WorkPlacementContext) =>
      Effect.gen(function* readLedgerFactsEffect() {
        const placementId = requiredId(placement.placementId);

        if (placementId === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        const row = yield* run(
          "read_work_records",
          async () =>
            await db.placement.findUnique({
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
              where: { id: placementId },
            })
        );

        if (row === null) {
          return yield* ojtRecordsNotFoundError("placement");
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

    readLedgerState: (placement: WorkPlacementContext) =>
      Effect.gen(function* readLedgerStateEffect() {
        const placementId = requiredId(placement.placementId);

        if (placementId === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        const row = yield* run(
          "read_work_records",
          async () =>
            await db.placementLedger.findUnique({
              select: {
                departmentPeriods: true,
                privateDetails: true,
              },
              where: { placementId },
            })
        );

        if (row === null) {
          return { departmentPeriods: [], privateDetails: null };
        }

        return {
          departmentPeriods: parseDepartmentPeriods(row.departmentPeriods),
          privateDetails: parsePrivateDetails(row.privateDetails),
        } satisfies StoredPlacementLedger;
      }),

    readPlacementBySlug: (slug: string) =>
      run("read_work_records", async () => await findPlacement({ slug })),

    milestoneRepresentative: (placementId: string) =>
      Effect.gen(function* milestoneRepresentativeEffect() {
        const id = requiredId(placementId);

        if (id === null) {
          return null;
        }

        const placement = yield* run(
          "read_work_records",
          async () =>
            await db.placement.findFirst({
              where: {
                id,
                source: "internal",
                externalRequestId: null,
                company: {
                  archivedAt: null,
                  employerUser: {
                    role: "company_representative",
                    status: "active",
                    banned: false,
                  },
                },
              },
              select: {
                company: {
                  select: {
                    employerUser: { select: { id: true, email: true } },
                  },
                },
              },
            })
        );

        const user = placement?.company.employerUser;

        return user ? { email: user.email, userId: String(user.id) } : null;
      }),
    releaseCreditOnce: (input: {
      milestone: "creditReleasedAt" | "pefUnlockedAt" | "creditTargetReachedAt";
      now: Date;
      placementId: string;
    }) =>
      Effect.gen(function* releaseCreditOnceEffect() {
        const placementId = requiredId(input.placementId);

        if (placementId === null) {
          return false;
        }

        const updated = yield* run(
          "release_credit",
          async () =>
            await db.placement.updateMany({
              data: { [input.milestone]: input.now },
              where: { [input.milestone]: null, id: placementId },
            })
        );

        return updated.count === 1;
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
          return yield* ojtRecordsConflictError("hold_already_released", {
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
              select: holdSelect,
              where: { id: existing.id },
            })
        );

        return mapHold(row);
      }),

    reviewMoaProposal: (input: ReviewMoaProposalInput) =>
      Effect.gen(function* reviewMoaProposalEffect() {
        const placementId = requiredId(input.placementId);
        const reviewedById = requiredId(input.reviewedById);

        if (placementId === null || reviewedById === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        const parsedProposalId = toBigIntId(input.proposalSlug);

        const existing = yield* run(
          "review_moa_proposal",
          async () =>
            await db.placementMoaProposal.findFirst({
              select: { id: true, status: true },
              where: {
                OR:
                  parsedProposalId === null
                    ? [{ slug: input.proposalSlug }]
                    : [{ id: parsedProposalId }, { slug: input.proposalSlug }],
                placementId,
              },
            })
        );

        if (existing === null) {
          return yield* ojtRecordsNotFoundError("submission");
        }

        if (existing.status !== "submitted") {
          return yield* ojtRecordsConflictError("moa_coverage_invalid", {
            status: "proposal_not_submitted",
          });
        }

        const row = yield* run(
          "review_moa_proposal",
          async () =>
            await db.placementMoaProposal.update({
              data: {
                reviewReason: input.reason,
                reviewedAt: new Date(),
                reviewedById,
                status: input.decision === "approve" ? "approved" : "rejected",
              },
              select: proposalSelect,
              where: { id: existing.id },
            })
        );

        return mapProposal(row);
      }),

    saveLedger: (input: SaveLedgerInput) =>
      Effect.gen(function* saveLedgerEffect() {
        const placementId = requiredId(input.placementId);
        const updatedById = requiredId(input.updatedById);

        if (placementId === null || updatedById === null) {
          return yield* ojtRecordsValidationError("placement_record_missing");
        }

        const departmentPeriods = input.departmentPeriods.map((period) => ({
          department: period.department,
          endedOn: period.endedOn,
          notes: period.notes ?? null,
          startedOn: period.startedOn,
        })) satisfies Prisma.InputJsonValue;

        const privateDetails: Prisma.InputJsonValue | typeof Prisma.DbNull =
          input.privateDetails === null
            ? Prisma.DbNull
            : (input.privateDetails satisfies Prisma.InputJsonValue);

        const row = yield* run(
          "save_draft",
          async () =>
            await db.placementLedger.upsert({
              create: {
                departmentPeriods,
                placementId,
                privateDetails,
                slug: randomUUID(),
                updatedById,
              },
              select: {
                departmentPeriods: true,
                privateDetails: true,
              },
              update: {
                departmentPeriods,
                privateDetails,
                updatedById,
              },
              where: { placementId },
            })
        );

        return {
          departmentPeriods: parseDepartmentPeriods(row.departmentPeriods),
          privateDetails: parsePrivateDetails(row.privateDetails),
        } satisfies StoredPlacementLedger;
      }),
  };
};

export const createPrismaWorkRecordsRepository = () =>
  repositoryOnActiveDatabase(buildPrismaWorkRecordsRepository);
