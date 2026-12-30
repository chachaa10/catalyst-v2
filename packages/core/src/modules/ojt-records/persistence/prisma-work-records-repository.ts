import { randomUUID } from "node:crypto";

import type {
  Database,
  DatabaseClient,
  ResultType,
  Condition,
  ModelAccessor,
} from "@catalyst-v2/db";
import { and, or } from "@catalyst-v2/db";
import type { Contract } from "@catalyst-v2/db/generated8";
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

type StoredJsonValue =
  | string
  | number
  | boolean
  | null
  | readonly StoredJsonValue[]
  | { readonly [key: string]: StoredJsonValue };

const run = <A>(reason: OjtRecordsDatabaseReason, tryRun: () => Promise<A>) =>
  Effect.tryPromise({
    catch: (cause) => ojtRecordsDatabaseError(reason, cause),
    try: tryRun,
  });

const dateOf = (value: Date | string) =>
  value instanceof Date ? value : new Date(value);

const dateKeyOf = (value: Date | string | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  return value instanceof Date
    ? value.toISOString().slice(0, 10)
    : value.slice(0, 10);
};

const isoOf = (value: Date | string | null | undefined) =>
  value === null || value === undefined ? null : dateOf(value).toISOString();

const idOf = (value: bigint | null | undefined) =>
  value === null || value === undefined ? null : String(value);

const requiredId = (value: string) => toBigIntId(value);

const normalizeWorkplace = (value: string | null | undefined) =>
  (value ?? "").trim().toLowerCase().replaceAll(/\s+/gu, " ");

const workplaceScopeOf = (placement: WorkPlacementContext) =>
  placement.branchName ?? placement.companyName;

const placementQuery = (client: DatabaseClient) =>
  client.orm.public.Placement.select(
    "adviserId",
    "carryOverMinutes",
    "confirmedAt",
    "creditCeilingHoursSnapshot",
    "deployedAt",
    "externalRequestId",
    "id",
    "officialStartDate",
    "dailyLimitMinutesSnapshot",
    "pefUnlockedAt",
    "pefThresholdHoursSnapshot",
    "positionTitle",
    "requiredHoursSnapshot",
    "schedule",
    "slug",
    "source",
    "status",
    "studentId"
  )
    .include("adviser", (r) => r.select("id", "name"))
    .include("branch", (r) => r.include("location", (l) => l.select("address")))
    .include("company", (r) =>
      r.select("employerUserId", "id", "registeredName")
    )
    .include("enrollment", (r) =>
      r
        .select("termId", "yearLevel")
        .include("term", (t) => t.select("endDate"))
    )
    .include("program", (r) => r.select("abbreviation", "id", "name"))
    .include("section", (r) =>
      r
        .select("generatedName", "id", "termId", "yearLevel")
        .include("term", (t) => t.select("endDate", "id"))
    )
    .include("student", (r) =>
      r
        .select("email", "id", "name")
        .include("studentProfile", (p) => p.select("studentId"))
    );

type PlacementRow = ResultType<ReturnType<typeof placementQuery>>;

const mapPlacementEnrollment = (row: PlacementRow) => ({
  sectionId: idOf(row.section?.id),
  sectionName: row.section?.generatedName ?? null,
  semesterEndDate: dateKeyOf(
    row.enrollment?.term?.endDate ?? row.section?.term?.endDate
  ),
  termId: idOf(row.enrollment?.termId ?? row.section?.termId ?? null),
  yearLevel: row.enrollment?.yearLevel ?? row.section?.yearLevel ?? null,
});

const placementRelationsOf = (row: PlacementRow) => ({
  adviserId: idOf(row.adviserId ?? row.adviser?.id),
  adviserName: row.adviser?.name ?? null,
  branchName: row.branch?.location?.address ?? null,
  companyEmployerUserId: idOf(row.company?.employerUserId),
  companyId: String(row.company?.id ?? ""),
  companyName: row.company?.registeredName ?? "",
  programCode: row.program?.abbreviation ?? "",
  programId: String(row.program?.id ?? ""),
  programName: row.program?.name ?? "",
});

const placementStudentOf = (row: PlacementRow) => ({
  studentEmail: row.student?.email ?? "",
  studentId: String(row.student?.id ?? ""),
  studentName: row.student?.name ?? "",
  studentNumber: row.student?.studentProfile?.studentId ?? null,
});

const mapPlacement = (row: PlacementRow) =>
  ({
    ...placementRelationsOf(row),
    ...placementStudentOf(row),
    carryOverMinutes: row.carryOverMinutes,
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
    requiredHoursSnapshot: row.requiredHoursSnapshot,
    schedule: row.schedule,
    source: row.source === "external" ? "external" : "internal",
    status: row.status,
    slug: row.slug,
    ...mapPlacementEnrollment(row),
  }) satisfies WorkPlacementContext;

const mapPlacementRows = (rows: readonly PlacementRow[]) =>
  rows.map(mapPlacement);

const moaCoverageQuery = (client: DatabaseClient) =>
  client.orm.public.PlacementMoaCoverage.select(
    "agreementReference",
    "companyId",
    "coveredFrom",
    "coveredProgramId",
    "coveredUntil",
    "coveredWorkplace",
    "createdAt",
    "isActive",
    "notes",
    "notarized",
    "placementId",
    "proposalId",
    "sharedAgreementId",
    "slug",
    "verifiedAt",
    "verifiedById"
  )
    .include("document", (r) => r.select("slug"))
    .include("verifiedBy", (r) => r.select("name"));

type MoaCoverageSelectRow = ResultType<ReturnType<typeof moaCoverageQuery>>;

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

const sharedMoaCoverageQuery = (client: DatabaseClient) =>
  moaCoverageQuery(client).include("placement", (p) =>
    p.include("company", (c) => c.select("registeredName"))
  );

type SharedMoaCoverageSelectRow = ResultType<
  ReturnType<typeof sharedMoaCoverageQuery>
>;

const mapSharedMoa = (row: SharedMoaCoverageSelectRow) =>
  ({
    agreementReference: row.agreementReference ?? "",
    companyId: String(row.companyId),
    companyName: row.placement?.company?.registeredName ?? "",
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

const holdQuery = (client: DatabaseClient) =>
  client.orm.public.PlacementHold.select(
    "createdAt",
    "createdById",
    "endsOn",
    "idempotencyKey",
    "placementId",
    "reason",
    "releaseReason",
    "releasedAt",
    "releasedById",
    "slug",
    "source",
    "startsOn",
    "status"
  ).include("createdBy", (r) => r.select("name"));

type HoldSelectRow = ResultType<ReturnType<typeof holdQuery>>;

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

const overtimeQuery = (client: DatabaseClient) =>
  client.orm.public.OvertimeAuthorization.select(
    "conditions",
    "coveredFrom",
    "coveredUntil",
    "createdAt",
    "decidedAt",
    "decidedById",
    "decisionReason",
    "documentId",
    "id",
    "idempotencyKey",
    "maxMinutes",
    "placementId",
    "slug",
    "status",
    "studentId",
    "submittedAt"
  )
    .include("decidedBy", (r) => r.select("name"))
    .include("document", (r) => r.select("originalFilename", "slug"));

type OvertimeSelectRow = ResultType<ReturnType<typeof overtimeQuery>>;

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

const proposalQuery = (client: DatabaseClient) =>
  client.orm.public.PlacementMoaProposal.select(
    "agreementReference",
    "createdAt",
    "id",
    "kind",
    "placementId",
    "reviewReason",
    "reviewedAt",
    "reviewedById",
    "slug",
    "status",
    "studentId",
    "terms"
  )
    .include("document", (r) => r.select("slug"))
    .include("reviewedBy", (r) => r.select("name"));

type ProposalSelectRow = ResultType<ReturnType<typeof proposalQuery>>;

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

const creditCoverageQuery = (client: DatabaseClient) =>
  client.orm.public.PlacementMoaCoverage.select(
    "agreementReference",
    "coveredFrom",
    "coveredProgramId",
    "coveredUntil",
    "coveredWorkplace",
    "isActive",
    "notarized",
    "placementId",
    "slug"
  );

type CreditCoverageRow = ResultType<ReturnType<typeof creditCoverageQuery>>;

const mapCreditCoverage = (row: CreditCoverageRow) =>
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

type PlacementAccessor = ModelAccessor<Contract, "Placement", "public">;

type PlacementCondition = (x: PlacementAccessor) => Condition<Contract>;

type MoaCoverageCondition = (
  x: ModelAccessor<Contract, "PlacementMoaCoverage", "public">
) => Condition<Contract>;

const anyPlacementScope =
  (scopes: readonly PlacementCondition[]) => (x: PlacementAccessor) =>
    or(...scopes.map((scope) => scope(x)));

const termPlacementWhere = (termId: bigint) => (x: PlacementAccessor) =>
  or(
    x.enrollment.some((r) => r.termId.eq(termId)),
    x.section.some((r) => r.termId.eq(termId))
  );

const assignmentPlacementScopes = (
  assignments: readonly {
    programId: bigint | null;
    sectionId: bigint | null;
    termId: bigint;
  }[]
) => {
  const scopes: PlacementCondition[] = [];

  for (const assignment of assignments) {
    if (assignment.programId === null) {
      continue;
    }

    const termCondition = termPlacementWhere(assignment.termId);
    const { programId, sectionId } = assignment;

    scopes.push((x) =>
      and(
        termCondition(x),
        x.programId.eq(programId),
        ...(sectionId === null ? [] : [x.sectionId.eq(sectionId)])
      )
    );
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

const parseDepartmentPeriods = (value: StoredJsonValue) => {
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

const parsePrivateDetails = (value: StoredJsonValue | null) =>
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
        await db.orm.public.File.select("id", "scanStatus", "uploadedById")
          .where({ slug: input.documentId })
          .first()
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
      async () => await holdQuery(db).where({ idempotencyKey }).first()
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
      async () => await overtimeQuery(db).where({ idempotencyKey }).first()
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
          await holdQuery(db).create({
            createdById,
            endsOn: input.endsOn,
            idempotencyKey: input.idempotencyKey,
            placementId,
            reason: input.reason,
            slug: randomUUID(),
            source: input.source,
            startsOn: input.startsOn,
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
          await overtimeQuery(db).create({
            conditions: input.conditions,
            coveredFrom: input.coveredFrom,
            coveredUntil: input.coveredUntil,
            documentId,
            idempotencyKey: input.idempotencyKey,
            maxMinutes: input.maxMinutes,
            placementId,
            slug: randomUUID(),
            status: "pending",
            studentId,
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
        await db.orm.public.MoaSharedAgreement.select(
          "agreementReference",
          "companyId",
          "coveredProgramId",
          "coveredWorkplace",
          "id",
          "isActive",
          "notarized"
        )
          .where((x) =>
            parsed === null
              ? x.slug.eq(input.lookup)
              : or(x.id.eq(parsed), x.slug.eq(input.lookup))
          )
          .first()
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
        await db.orm.public.PlacementMoaProposal.select(
          "agreementReference",
          "id",
          "status"
        )
          .where((x) =>
            and(
              x.placementId.eq(input.placementId),
              parsed === null
                ? x.slug.eq(input.lookup)
                : or(x.id.eq(parsed), x.slug.eq(input.lookup))
            )
          )
          .first()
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

const coverageFactsByPlacement = (rows: readonly CreditCoverageRow[]) => {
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
    coveredFrom: string;
    coveredUntil: string | null;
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
    workDate: string;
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
  date: string | null,
  m: { notarized: boolean; coveredFrom: string; coveredUntil: string | null }
) => {
  if (date === null || date === "") {
    return "No start date";
  }

  return m.notarized &&
    m.coveredFrom <= date &&
    (m.coveredUntil === null || date <= m.coveredUntil)
    ? "Covered"
    : "Not covered";
};

const weekStatuses = new Map([
  ["approved", "Verified"],
  ["draft", "Missing"],
]);

const reportWeeks = (
  reports: readonly {
    status: string;
    weekStartDate: string;
    weekEndDate: string;
  }[],
  records: readonly { workDate: string }[]
) => {
  const weeks = new Map<string, string>();

  for (const report of reports) {
    weeks.set(
      report.weekStartDate.slice(0, 10),
      weekStatuses.get(report.status) ?? report.status.replaceAll("_", " ")
    );
  }

  for (const { workDate } of records) {
    const day = dateOf(workDate);

    if (
      !reports.some(
        (r) =>
          r.weekStartDate <= workDate.slice(0, 10) &&
          workDate.slice(0, 10) <= r.weekEndDate
      )
    ) {
      const monday = new Date(day);
      monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
      weeks.set(monday.toISOString().slice(0, 10), "Missing");
    }
  }

  return [...weeks.entries()];
};

const buildPrismaWorkRecordsRepository = (db: Database) => {
  const reportAssignments = async (parsed: bigint) =>
    await db.orm.public.AdviserAssignment.select(
      "yearLevel",
      "programId",
      "termId",
      "sectionId"
    )
      .where((x) =>
        and(
          x.adviserId.eq(parsed),
          x.status.eq("active"),
          x.revokedAt.eq(null),
          x.programId.neq(null),
          x.term.some((t) => t.archivedAt.eq(null)),
          x.adviser.some((a) =>
            and(
              a.status.eq("active"),
              a.role.eq("adviser"),
              a.archivedAt.eq(null)
            )
          )
        )
      )
      .all();

  const findPlacement = async (where: PlacementCondition) => {
    const row = await placementQuery(db).where(where).first();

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

    if (
      adviserId === null ||
      programId === null ||
      termId === null ||
      (input.sectionId !== null && sectionId === null)
    ) {
      return false;
    }

    const assignments = await reportAssignments(adviserId);

    return assignments.some(
      (assignment) =>
        assignment.programId === programId &&
        assignment.termId === termId &&
        (assignment.sectionId === null || assignment.sectionId === sectionId)
    );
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
          db.orm.public.TimeRecord.select(
            "placementId",
            "renderedMinutes",
            "status",
            "workDate"
          )
            .orderBy([(x) => x.workDate.asc(), (x) => x.timeIn.asc()])
            .where((x) => x.placementId.in(placementIds))
            .all(),
          db.orm.public.OvertimeAuthorization.select(
            "coveredFrom",
            "coveredUntil",
            "id",
            "maxMinutes",
            "placementId",
            "status"
          )
            .orderBy([(x) => x.coveredFrom.asc(), (x) => x.id.asc()])
            .where((x) => x.placementId.in(placementIds))
            .all(),
          creditCoverageQuery(db)
            .where((x) => x.placementId.in(placementIds))
            .all(),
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
                  (x: ModelAccessor<Contract, "Enrollment", "public">) =>
                    and(
                      x.programId.eq(programId),
                      x.termId.eq(termId),
                      ...(sectionId === null
                        ? []
                        : [x.sectionId.eq(sectionId)]),
                      ...(yearLevel === null ? [] : [x.yearLevel.eq(yearLevel)])
                    ),
                ]
        );

        const rows = await db.orm.public.Enrollment.select("id")
          .include("student", (r) => r.select("name"))
          .include("section", (r) => r.select("generatedName"))
          .include("term", (r) => r.select("name"))
          .include("program", (r) => r.select("name"))
          .where((x) =>
            and(
              or(...scopes.map((scope) => scope(x))),
              x.status.eq("enrolled"),
              x.student.some((s) =>
                and(s.role.eq("student"), s.archivedAt.eq(null))
              ),
              x.placements.none()
            )
          )
          .orderBy((x) => x.id.asc())
          .limit(1001)
          .all();

        return rows.map((r) => [
          r.student?.name ?? "",
          r.section?.generatedName ?? "",
          "",
          r.program?.name ?? "",
          r.term?.name ?? "",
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
          ({ programId, termId, sectionId, yearLevel }) =>
            programId === null
              ? []
              : [
                  (x: PlacementAccessor) =>
                    and(
                      x.programId.eq(programId),
                      ...(sectionId === null
                        ? []
                        : [x.sectionId.eq(sectionId)]),
                      or(
                        x.enrollment.some((e) =>
                          and(
                            e.termId.eq(termId),
                            e.programId.eq(programId),
                            ...(yearLevel === null
                              ? []
                              : [e.yearLevel.eq(yearLevel)])
                          )
                        ),
                        and(
                          x.enrollmentId.eq(null),
                          x.section.some((s) =>
                            and(
                              s.termId.eq(termId),
                              s.programId.eq(programId),
                              ...(yearLevel === null
                                ? []
                                : [s.yearLevel.eq(yearLevel)])
                            )
                          )
                        )
                      )
                    ),
                ]
        );

        if (!scopes.length) {
          return [];
        }

        const rows = await db.orm.public.Placement.select(
          "slug",
          "officialStartDate"
        )
          .include("section", (r) =>
            r.select("generatedName").include("term", (t) => t.select("name"))
          )
          .include("enrollment", (r) =>
            r.include("term", (t) => t.select("name"))
          )
          .include("weeklyReports", (r) =>
            r.select("status", "weekStartDate", "weekEndDate")
          )
          .include("timeRecords", (r) =>
            r
              .select("workDate")
              .where((x) => x.status.notIn(["voided", "rejected"]))
          )
          .include("moaCoverages", (r) =>
            r
              .select(
                "agreementReference",
                "coveredFrom",
                "coveredUntil",
                "notarized"
              )
              .where({ isActive: true })
          )
          .include("pefEvents", (r) =>
            r
              .select("kind", "score")
              .orderBy((x) => x.id.desc())
              .limit(1)
          )
          .where((x) =>
            and(
              x.adviserId.eq(parsed),
              anyPlacementScope(scopes)(x),
              x.slug.in([...slugs])
            )
          )
          .all();

        return rows.map((row) => ({
          slug: row.slug,
          section: row.section?.generatedName ?? "",
          term: row.enrollment?.term?.name ?? row.section?.term?.name ?? "",
          weeks: reportWeeks(row.weeklyReports, row.timeRecords),
          agreements: row.moaCoverages.map((m) => [
            m.agreementReference ?? "",
            m.coveredFrom.slice(0, 10),
            m.coveredUntil?.slice(0, 10) ?? "",
            coverageAtStart(row.officialStartDate, m),
          ]),
          kind: row.pefEvents[0]?.kind ?? null,
          score: row.pefEvents[0]?.score ?? null,
        }));
      }),
    pefAdviserEmail: (adviserId: string) =>
      run("read_work_records", async () => {
        const account = await db.orm.public.User.select("email")
          .where((x) => and(x.id.eq(BigInt(adviserId)), x.status.eq("active")))
          .first();

        return account?.email ?? null;
      }),

    completionFacts: (slugs: readonly string[], today: string) =>
      run("read_work_records", async () => {
        const rows = await db.orm.public.Placement.select(
          "slug",
          "ledgerApprovedAt",
          "narrativeRecordedAt",
          "narrativeApprovedAt",
          "completedAt"
        )
          .include("certificateReceipts", (r) =>
            r
              .select("certifiedHours")
              .orderBy((x) => x.id.desc())
              .limit(1)
          )
          .include("pefEvents", (r) =>
            r
              .select("score")
              .orderBy((x) => x.id.desc())
              .limit(1)
          )
          .include("weeklyReports", (r) =>
            r.select("status", "weekStartDate", "weekEndDate")
          )
          .include("timeRecords", (r) =>
            r
              .select("status", "workDate")
              .where((x) => x.status.notIn(["voided", "rejected"]))
          )
          .include("holds", (r) =>
            r
              .where((x) =>
                and(
                  x.status.eq("active"),
                  or(x.endsOn.eq(null), x.endsOn.gte(today))
                )
              )
              .count()
          )
          .include("overtimeAuthorizations", (r) =>
            r.where({ status: "pending" }).count()
          )
          .include("placementChangeRequestsPlacement", (r) =>
            r.where({ status: "pending" }).count()
          )
          .where((x) => x.slug.in([...slugs]))
          .all();

        return rows.map((row) => ({
          slug: row.slug,
          hours: row.certificateReceipts[0]?.certifiedHours ?? null,
          ledger: row.ledgerApprovedAt !== null,
          recorded: row.narrativeRecordedAt,
          approved: row.narrativeApprovedAt !== null,
          completed: row.completedAt,
          score: row.pefEvents[0]?.score ?? null,
          unresolved:
            row.holds > 0 ||
            row.overtimeAuthorizations > 0 ||
            row.placementChangeRequestsPlacement > 0,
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
        const matched = db.orm.public.Placement.where((x) =>
          and(
            x.slug.eq(slug),
            x.adviserId.eq(BigInt(adviserId)),
            x.status.in(["active", "pending_completion_review"]),
            x.completedAt.eq(null)
          )
        );

        const updated =
          date === null
            ? await matched
                .where({ ledgerApprovedAt: null })
                .updateAndCount({ ledgerApprovedAt: now })
            : await matched
                .where((x) => x.ledgerApprovedAt.neq(null))
                .updateAndCount({
                  status: "completed",
                  completedAt: now,
                  officialCompletionDate: date,
                });

        return updated === 1;
      }),
    lockCompletion: (slug: string, adviserId: string) =>
      run("confirm_completion", async () => {
        await db.orm.public.Placement.where({ slug }).forUpdate().first();
        await db.orm.public.AdviserAssignment.where((x) =>
          x.adviserId.eq(BigInt(adviserId))
        )
          .forShare()
          .first();
        await db.execute(
          db.raw.sql`LOCK TABLE requirements IN SHARE MODE`
            .affectedCount()
            .build()
        );
      }),
    lockPef: (slug: string) =>
      run("record_pef", async () => {
        await db.orm.public.Placement.where({ slug }).forUpdate().first();
      }),
    pefHistory: (placementId: string, scanId?: string, scanOffset?: number) =>
      run("read_work_records", async () => {
        const events = await db.orm.public.PefEvent.where((x) =>
          and(
            x.placementId.eq(BigInt(placementId)),
            ...(scanId === undefined ? [] : [x.slug.eq(scanId)]),
            ...(scanOffset === undefined ? [] : [x.kind.eq("upload")])
          )
        )
          .include("file", (f) => f.select("scanStatus"))
          .orderBy((x) => x.id.desc())
          .offset(scanOffset ?? 0)
          .limit(scanOffset === undefined ? 1 : 26)
          .all();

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
        const saved = await db.orm.public.PefEvent.select("slug").create({
          ...entry,
          placementId: BigInt(placementId),
        });

        return saved.slug;
      }),
    latestCertificateHours: (placementId: string) =>
      run("read_work_records", async () => {
        const receipt = await db.orm.public.CertificateReceipt.select(
          "certifiedHours"
        )
          .where({ placementId: BigInt(placementId) })
          .orderBy((x) => x.id.desc())
          .first();

        return receipt?.certifiedHours ?? null;
      }),
    recordCertificate: (input: {
      placementId: string;
      adviserId: string;
      certifiedHours: number;
    }) =>
      run("record_certificate", async () => {
        await db.orm.public.CertificateReceipt.create({
          placementId: BigInt(input.placementId),
          adviserId: BigInt(input.adviserId),
          certifiedHours: input.certifiedHours,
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
            await db.orm.public.Placement.select("companyId", "programId")
              .where({ id: placementId })
              .first()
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
            await moaCoverageQuery(db).create({
              agreementReference:
                input.agreementReference ??
                links.sharedAgreement?.agreementReference ??
                links.proposal?.agreementReference ??
                null,
              companyId,
              coveredFrom: input.coveredFrom,
              coveredProgramId:
                input.coveredProgramId === null
                  ? null
                  : toBigIntId(input.coveredProgramId),
              coveredUntil: input.coveredUntil,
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
              await db.orm.public.File.select(
                "id",
                "scanStatus",
                "uploadedById"
              )
                .where({ slug: input.documentId ?? "" })
                .first()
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
            await proposalQuery(db).create({
              agreementReference: input.agreementReference,
              documentId: documentFileId,
              kind: input.kind,
              placementId,
              slug: randomUUID(),
              status: "submitted",
              studentId,
              terms: input.terms,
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
            await db.orm.public.OvertimeAuthorization.select("id", "status")
              .include("placement", (r) => r.select("adviserId"))
              .where((x) =>
                and(x.placementId.eq(placementId), x.slug.eq(input.slug))
              )
              .first()
        );

        if (
          existing === null ||
          existing.placement?.adviserId !== decidedById
        ) {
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
            await overtimeQuery(db)
              .where({ id: existing.id })
              .updateFirst({
                decidedAt: new Date(),
                decidedById,
                decisionReason: input.reason,
                status: input.decision === "approve" ? "approved" : "denied",
              })
        );

        if (row === null) {
          return yield* ojtRecordsNotFoundError("placement");
        }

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
          async () => await reportAssignments(parsed)
        );

        const scopes = assignmentPlacementScopes(assignments);

        if (scopes.length === 0) {
          return [];
        }

        const rows = yield* run(
          "read_work_records",
          async () =>
            await placementQuery(db)
              .where((x) =>
                and(x.adviserId.eq(parsed), anyPlacementScope(scopes)(x))
              )
              .orderBy([(x) => x.confirmedAt.desc(), (x) => x.id.desc()])
              .offset(page.offset)
              .limit(page.limit)
              .all()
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
            await placementQuery(db)
              .where((x) =>
                and(
                  x.company.some((c) =>
                    and(c.archivedAt.eq(null), c.employerUserId.eq(parsed))
                  ),
                  x.externalRequestId.eq(null),
                  x.source.eq("internal")
                )
              )
              .orderBy([(x) => x.confirmedAt.desc(), (x) => x.id.desc()])
              .offset(page.offset)
              .limit(page.limit)
              .all()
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
            await holdQuery(db)
              .where((x) =>
                activeOn === undefined
                  ? x.placementId.eq(parsed)
                  : and(
                      x.placementId.eq(parsed),
                      x.status.eq("active"),
                      x.startsOn.lte(activeOn),
                      or(x.endsOn.eq(null), x.endsOn.gte(activeOn))
                    )
              )
              .orderBy([(x) => x.startsOn.desc(), (x) => x.id.desc()])
              .limit(activeOn === undefined ? 200 : 1)
              .all()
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
            await moaCoverageQuery(db)
              .where({ placementId: parsed })
              .orderBy([(x) => x.coveredFrom.desc(), (x) => x.id.desc()])
              .limit(200)
              .all()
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
            await proposalQuery(db)
              .where({ placementId: parsed })
              .orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()])
              .limit(100)
              .all()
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
        const conditions: MoaCoverageCondition[] = [
          (x) =>
            input.agreementReference === null
              ? x.agreementReference.neq(null)
              : x.agreementReference.ilike(`%${input.agreementReference}%`),
        ];

        if (input.adviserId !== null) {
          const adviserId = requiredId(input.adviserId);

          if (adviserId === null) {
            return [];
          }

          const assignments = yield* run(
            "read_work_records",
            async () => await reportAssignments(adviserId)
          );

          const scopes = assignmentPlacementScopes(assignments);

          if (scopes.length === 0) {
            return [];
          }

          const placementScope = anyPlacementScope(scopes);

          conditions.push((x) => x.placement.some(placementScope));
        }

        const rows = yield* run(
          "read_work_records",
          async () =>
            await sharedMoaCoverageQuery(db)
              .where((x) => and(...conditions.map((condition) => condition(x))))
              .orderBy([
                (x) => x.agreementReference.asc(),
                (x) => x.coveredFrom.desc(),
                (x) => x.id.desc(),
              ])
              .offset(input.offset)
              .limit(input.limit)
              .all()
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
            await overtimeQuery(db)
              .where({ placementId: parsed })
              .orderBy([(x) => x.submittedAt.desc(), (x) => x.id.desc()])
              .limit(200)
              .all()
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
            await db.orm.public.Placement.select(
              "officialStartDate",
              "positionTitle",
              "schedule",
              "supervisorName"
            )
              .include("adviser", (r) => r.select("name"))
              .include("company", (r) => r.select("registeredName"))
              .include("program", (r) => r.select("abbreviation", "name"))
              .include("section", (r) => r.select("generatedName"))
              .include("student", (r) =>
                r
                  .select("name")
                  .include("studentProfile", (p) => p.select("studentId"))
              )
              .where({ id: placementId })
              .first()
        );

        if (row === null) {
          return yield* ojtRecordsNotFoundError("placement");
        }

        return {
          adviserName: row.adviser?.name ?? null,
          companyName: row.company?.registeredName ?? "",
          officialStartDate: dateKeyOf(row.officialStartDate),
          positionTitle: row.positionTitle,
          programCode: row.program?.abbreviation ?? "",
          programName: row.program?.name ?? "",
          schedule: row.schedule,
          sectionName: row.section?.generatedName ?? null,
          semesterEndDate: placement.semesterEndDate,
          studentId: placement.studentId,
          studentName: row.student?.name ?? "",
          studentNumber: row.student?.studentProfile?.studentId ?? null,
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
            await db.orm.public.PlacementLedger.select(
              "departmentPeriods",
              "privateDetails"
            )
              .where({ placementId })
              .first()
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
      run(
        "read_work_records",
        async () => await findPlacement((x) => x.slug.eq(slug))
      ),

    milestoneRepresentative: (placementId: string) =>
      Effect.gen(function* milestoneRepresentativeEffect() {
        const id = requiredId(placementId);

        if (id === null) {
          return null;
        }

        const placement = yield* run(
          "read_work_records",
          async () =>
            await db.orm.public.Placement.select("id")
              .include("company", (c) =>
                c.include("employerUser", (u) => u.select("id", "email"))
              )
              .where((x) =>
                and(
                  x.id.eq(id),
                  x.source.eq("internal"),
                  x.externalRequestId.eq(null),
                  x.company.some((c) =>
                    and(
                      c.archivedAt.eq(null),
                      c.employerUser.some((u) =>
                        and(
                          u.role.eq("company_representative"),
                          u.status.eq("active"),
                          u.banned.eq(false)
                        )
                      )
                    )
                  )
                )
              )
              .first()
        );

        const user = placement?.company?.employerUser;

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

        const updated = yield* run("release_credit", async () => {
          const matched = db.orm.public.Placement.where({ id: placementId });

          if (input.milestone === "creditReleasedAt") {
            return await matched
              .where((x) => x.creditReleasedAt.eq(null))
              .updateAndCount({ creditReleasedAt: input.now });
          }

          if (input.milestone === "pefUnlockedAt") {
            return await matched
              .where((x) => x.pefUnlockedAt.eq(null))
              .updateAndCount({ pefUnlockedAt: input.now });
          }

          return await matched
            .where((x) => x.creditTargetReachedAt.eq(null))
            .updateAndCount({ creditTargetReachedAt: input.now });
        });

        return updated === 1;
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
            await db.orm.public.PlacementHold.select("id", "status")
              .where((x) =>
                and(x.placementId.eq(placementId), x.slug.eq(input.holdSlug))
              )
              .first()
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
            await holdQuery(db).where({ id: existing.id }).updateFirst({
              releaseReason: input.reason,
              releasedAt: new Date(),
              releasedById,
              status: "released",
            })
        );

        if (row === null) {
          return yield* ojtRecordsNotFoundError("placement");
        }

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
            await db.orm.public.PlacementMoaProposal.select("id", "status")
              .where((x) =>
                and(
                  x.placementId.eq(placementId),
                  parsedProposalId === null
                    ? x.slug.eq(input.proposalSlug)
                    : or(
                        x.id.eq(parsedProposalId),
                        x.slug.eq(input.proposalSlug)
                      )
                )
              )
              .first()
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
            await proposalQuery(db)
              .where({ id: existing.id })
              .updateFirst({
                reviewReason: input.reason,
                reviewedAt: new Date(),
                reviewedById,
                status: input.decision === "approve" ? "approved" : "rejected",
              })
        );

        if (row === null) {
          return yield* ojtRecordsNotFoundError("submission");
        }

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
        }));

        const { privateDetails } = input;

        const row = yield* run(
          "save_draft",
          async () =>
            await db.orm.public.PlacementLedger.select(
              "departmentPeriods",
              "privateDetails"
            ).upsert({
              create: {
                departmentPeriods,
                placementId,
                privateDetails,
                slug: randomUUID(),
                updatedById,
              },
              update: {
                departmentPeriods,
                privateDetails,
                updatedById,
              },
              conflictOn: ["placementId"],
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
