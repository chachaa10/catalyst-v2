import { randomUUID } from "node:crypto";

import type { Database, CollectionRowOf } from "@catalyst-v2/db";
import { and, or } from "@catalyst-v2/db";
import type {
  CohortSettingRecord,
  CohortSettingsRepositoryContract,
  PlacementCohortSnapshot,
  ScheduledTransitionResult,
  TermCopyPreview,
  TermCopyResult,
  TermScheduleRecord,
} from "@core/modules/academics/application/cohort-settings";
import { CohortSettingsRepository } from "@core/modules/academics/application/cohort-settings";
import type {
  CohortError,
  CohortHoursInput,
} from "@core/modules/academics/application/errors/cohort-errors";
import {
  cohortConflictError,
  cohortDatabaseError,
  cohortForbiddenError,
  cohortNotFoundError,
  cohortValidationError,
  isCohortError,
  validateCohortHours,
} from "@core/modules/academics/application/errors/cohort-errors";
import type { AuditOutcome } from "@core/modules/academics/application/ports/academics-repository";
import type {
  AuditInput,
  AuditMetadata,
} from "@core/modules/audit/audit.public";
import { isNumericId, toBigIntId } from "@core/shared/keys";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Layer, Result } from "effect";

type Tx = DatabaseClient;

interface TermRecord {
  readonly archivedAt: Date | null;
  readonly autoActivateAt: Date | null;
  readonly autoCloseAt: Date | null;
  readonly code: string;
  readonly endDate: string;
  readonly id: bigint;
  readonly institutionId: bigint;
  readonly name: string;
  readonly slug: string;
  readonly startDate: string;
  readonly status: string;
}

interface ProgramRecord {
  readonly abbreviation: string;
  readonly id: bigint;
  readonly requiredHoursDefault: number;
  readonly slug: string;
}

interface UserRecord {
  readonly id: bigint;
  readonly slug: string;
}

type SettingRow = CollectionRowOf<ReturnType<typeof settingInclude>>;

const cohortDbCall = <A>(
  reason: string,
  run: (db: Tx) => Promise<Result.Result<A, CohortError>>
) =>
  withActiveDatabase((db) =>
    Effect.tryPromise({
      catch: (cause: unknown) =>
        cause instanceof Error && isCohortError(cause.cause)
          ? cause.cause
          : cohortDatabaseError(reason),
      try: async () => await run(db),
    }).pipe(Effect.flatMap(Effect.fromResult))
  );

const failWith: <A>(error: CohortError) => Result.Result<A, CohortError> = (
  error
) => Result.fail(error);

const audited = <T>(value: T, auditEvents: readonly AuditInput[]) =>
  ({ auditEvents, value }) satisfies AuditOutcome<T>;

const chain = async <T>(
  items: readonly T[],
  run: (item: T) => Promise<Result.Result<void, CohortError>>
) => {
  let pending: Promise<Result.Result<void, CohortError>> = Promise.resolve(
    Result.succeed(undefined)
  );

  for (const item of items) {
    pending = pending.then(async (result) =>
      Result.isFailure(result) ? result : await run(item)
    );
  }

  return await pending;
};

const sequential = async <T>(
  items: readonly T[],
  run: (item: T) => Promise<void>
) =>
  await chain(items, async (item) => {
    await run(item);

    return Result.succeed(undefined);
  });

const sequentialResult = async <T>(
  items: readonly T[],
  run: (item: T) => Promise<Result.Result<void, CohortError>>
) => await chain(items, run);

const event = (input: {
  action: string;
  actorId: string;
  actorRole: string;
  metadata?: AuditMetadata;
  reason?: string | null;
  targetId: string;
  targetType: string;
}) =>
  ({
    action: input.action,
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: input.metadata ?? null,
    outcome: "done",
    reason: input.reason ?? null,
    targetId: input.targetId,
    targetType: input.targetType,
  }) satisfies AuditInput;

const recordOf = (row: SettingRow) =>
  ({
    creditCeilingHours: row.creditCeilingHours,
    id: row.slug,
    lockedAt: row.lockedAt,
    lockedById: row.lockedById === null ? null : String(row.lockedById),
    overrideById: row.overrideById === null ? null : String(row.overrideById),
    overrideJustification: row.overrideJustification,
    pefThresholdHours: row.pefThresholdHours,
    programCode: row.program?.abbreviation ?? "",
    programId: row.program?.slug ?? "",
    requiredHours: row.requiredHours,
    termCode: row.term?.code ?? "",
    termId: row.term?.slug ?? "",
  }) satisfies CohortSettingRecord;

const settingInclude = (
  q: Database["orm"]["public"]["ProgramCohortSettings"]
) =>
  q
    .include("program", (r) => r.select("abbreviation", "slug"))
    .include("term", (r) => r.select("code", "slug"));

const findTerm: (
  db: Tx,
  idOrSlug: string
) => Promise<Result.Result<TermRecord, CohortError>> = async (db, idOrSlug) => {
  const row = isNumericId(idOrSlug)
    ? await db.orm.public.AcademicTerm.where((x) =>
        x.id.eq(toBigIntId(idOrSlug) ?? 0n)
      ).first()
    : await db.orm.public.AcademicTerm.where((x) =>
        x.slug.eq(idOrSlug)
      ).first();

  if (row === null) {
    return failWith(cohortNotFoundError("Term not found."));
  }

  return Result.succeed({
    archivedAt: row.archivedAt,
    autoActivateAt: row.autoActivateAt,
    autoCloseAt: row.autoCloseAt,
    code: row.code,
    endDate: row.endDate,
    id: row.id,
    institutionId: row.institutionId,
    name: row.name,
    slug: row.slug,
    startDate: row.startDate,
    status: row.status,
  });
};

const findProgram: (
  db: Tx,
  idOrSlug: string
) => Promise<Result.Result<ProgramRecord, CohortError>> = async (
  db,
  idOrSlug
) => {
  const row = isNumericId(idOrSlug)
    ? await db.orm.public.Program.where((x) =>
        x.id.eq(toBigIntId(idOrSlug) ?? 0n)
      ).first()
    : await db.orm.public.Program.where((x) => x.slug.eq(idOrSlug)).first();

  if (row === null) {
    return failWith(cohortNotFoundError("Program not found."));
  }

  return Result.succeed(row);
};

const findUser: (
  db: Tx,
  idOrSlug: string
) => Promise<Result.Result<UserRecord, CohortError>> = async (db, idOrSlug) => {
  const row = isNumericId(idOrSlug)
    ? await db.orm.public.User.where((x) =>
        x.id.eq(toBigIntId(idOrSlug) ?? 0n)
      ).first()
    : await db.orm.public.User.where((x) => x.slug.eq(idOrSlug)).first();

  if (row === null) {
    return failWith(cohortNotFoundError("Account not found."));
  }

  return Result.succeed(row);
};

const loadSetting: (
  db: Tx,
  termId: bigint,
  programId: bigint
) => Promise<Result.Result<SettingRow | null, CohortError>> = async (
  db,
  termId,
  programId
) => {
  const row = await db.orm.public.ProgramCohortSettings.where((x) =>
    and(x.termId.eq(termId), x.programId.eq(programId))
  )
    .with(settingInclude)
    .first();

  return Result.succeed(row);
};

const listSettings: (
  db: Tx,
  termId: bigint
) => Promise<Result.Result<readonly SettingRow[], CohortError>> = async (
  db,
  termId
) => {
  const rows = await db.orm.public.ProgramCohortSettings.where((x) =>
    x.termId.eq(termId)
  )
    .with(settingInclude)
    .orderBy([(x) => x.program.abbreviation.asc()])
    .all();

  return Result.succeed(rows);
};

const validateSetting = (row: SettingRow) =>
  validateCohortHours({
    creditCeilingHours: row.creditCeilingHours,
    pefThresholdHours: row.pefThresholdHours,
    requiredHours: row.requiredHours,
  });

type CohortTerm = Pick<TermRecord, "code" | "id" | "institutionId">;

const requireConfiguredCohorts = async (db: Tx, term: CohortTerm) => {
  const missing = await db.orm.public.Program.where((x) =>
    and(
      x.cohortSettings.none((r) => r.termId.eq(term.id)),
      x.institutionId.eq(term.institutionId),
      or(
        x.adviserAssignments.some((r) =>
          and(r.status.eq("active"), r.termId.eq(term.id))
        ),
        x.enrollments.some((r) =>
          and(r.status.eq("enrolled"), r.termId.eq(term.id))
        )
      )
    )
  )
    .select("abbreviation")
    .orderBy([(x) => x.abbreviation.asc()])
    .all();

  return missing.length === 0
    ? Result.succeed(undefined)
    : failWith<undefined>(
        cohortValidationError([
          {
            field: "requiredHours",
            message: `Configure cohort hours before activation for ${missing.map((program) => program.abbreviation).join(", ")}.`,
          },
        ])
      );
};

const hoursDiff = (before: SettingRow, after: SettingRow) => {
  const changes: string[] = [];

  if (before.requiredHours !== after.requiredHours) {
    changes.push(
      `Required hours: ${before.requiredHours} → ${after.requiredHours}`
    );
  }

  if (before.pefThresholdHours !== after.pefThresholdHours) {
    changes.push(
      `PEF eligibility hours: ${before.pefThresholdHours} → ${after.pefThresholdHours}`
    );
  }

  if (before.creditCeilingHours !== after.creditCeilingHours) {
    changes.push(
      `Credit ceiling: ${before.creditCeilingHours ?? "none"} → ${after.creditCeilingHours ?? "none"}`
    );
  }

  return changes;
};

const backfillPlacementSnapshots: (
  db: Tx,
  input: {
    actorId: string;
    actorRole: string;
    institutionId?: bigint;
  }
) => Promise<Result.Result<number, CohortError>> = async (db, input) => {
  const placements = await db.orm.public.Placement.where((x) =>
    x.pefThresholdHoursSnapshot.eq(null)
  )
    .include("enrollment", (enrollment) =>
      enrollment.include("term", (term) => term.select("institutionId"))
    )
    .all();

  let count = 0;

  const outcome = await sequentialResult(placements, async (placement) => {
    if (
      placement.enrollment === null ||
      (input.institutionId !== undefined &&
        placement.enrollment.term?.institutionId !== input.institutionId)
    ) {
      return Result.succeed(undefined);
    }

    const setting = await db.orm.public.ProgramCohortSettings.where((x) =>
      and(
        x.programId.eq(placement.programId),
        x.termId.eq(placement.enrollment?.termId ?? -1n)
      )
    ).first();

    if (setting === null || setting.lockedAt === null) {
      return Result.succeed(undefined);
    }

    const invalid = validateCohortHours({
      creditCeilingHours: setting.creditCeilingHours,
      pefThresholdHours: setting.pefThresholdHours,
      requiredHours: setting.requiredHours,
    });

    if (invalid !== null) {
      return failWith(invalid);
    }

    await db.orm.public.Placement.where((x) =>
      x.id.eq(placement.id)
    ).updateFirst({
      creditCeilingHoursSnapshot: setting.creditCeilingHours,
      pefThresholdHoursSnapshot: setting.pefThresholdHours,
      requiredHoursSnapshot: setting.requiredHours,
    });

    count += 1;

    return Result.succeed(undefined);
  });

  return Result.isFailure(outcome)
    ? failWith(outcome.failure)
    : Result.succeed(count);
};

const lockTermSettings: (
  db: Tx,
  input: {
    actorId: string;
    actorRole: string;
    actorBigInt: bigint;
    term: CohortTerm;
    reason: string;
  }
) => Promise<
  Result.Result<
    { readonly events: readonly AuditInput[]; readonly locked: number },
    CohortError
  >
> = async (db, input) => {
  const settingsResult = await listSettings(db, input.term.id);

  if (Result.isFailure(settingsResult)) {
    return failWith(settingsResult.failure);
  }

  const settings = settingsResult.success;

  const validation = await sequentialResult(settings, async (setting) => {
    const invalid = validateSetting(setting);

    return await Promise.resolve(
      invalid === null ? Result.succeed(undefined) : failWith(invalid)
    );
  });

  if (Result.isFailure(validation)) {
    return failWith(validation.failure);
  }

  const events: AuditInput[] = [];
  let locked = 0;

  await sequential(settings, async (setting) => {
    if (setting.lockedAt !== null) {
      return;
    }

    await db.orm.public.ProgramCohortSettings.where((x) =>
      x.id.eq(setting.id)
    ).updateFirst({
      lockedAt: new Date(),
      lockedById: input.actorBigInt,
      updatedById: input.actorBigInt,
    });

    locked += 1;

    events.push(
      event({
        action: "program_cohort_settings.lock",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: {
          creditCeilingHours: setting.creditCeilingHours,
          pefThresholdHours: setting.pefThresholdHours,
          requiredHours: setting.requiredHours,
          termCode: input.term.code,
        },
        reason: input.reason,
        targetId: setting.slug,
        targetType: "program_cohort_settings",
      })
    );
  });

  return Result.succeed({ events, locked });
};

export const lockTermLifecycle = async (db: Tx) => {
  await db.execute(
    db.raw
      .sql`SELECT pg_advisory_xact_lock(hashtext('catalyst-academic-term-lifecycle'))`
      .affectedCount()
      .build()
  );
};

export const activateTerm: (
  db: Tx,
  input: {
    activeTermPolicy: "reject" | "replace";
    actorId: string;
    actorRole: string;
    actorBigInt: bigint;
    term: CohortTerm & Pick<TermRecord, "slug" | "status">;
    reason: string;
    action: string;
    closed: string[];
  }
) => Promise<
  Result.Result<
    {
      readonly activated: readonly string[];
      readonly closed: readonly string[];
      readonly events: readonly AuditInput[];
      readonly locked: number;
      readonly snapshotted: number;
    },
    CohortError
  >
> = async (db, input) => {
  if (input.term.status === "active") {
    return Result.succeed({
      activated: [],
      closed: input.closed,
      events: [],
      locked: 0,
      snapshotted: 0,
    });
  }

  const activeTerms = await db.orm.public.AcademicTerm.where((x) =>
    and(
      x.archivedAt.eq(null),
      x.id.neq(input.term.id),
      x.institutionId.eq(input.term.institutionId),
      x.status.eq("active")
    )
  ).all();

  if (input.activeTermPolicy === "reject" && activeTerms.length > 0) {
    return failWith(
      cohortConflictError(
        "Only one active term is allowed. Close the active term first."
      )
    );
  }

  const configured = await requireConfiguredCohorts(db, input.term);

  if (Result.isFailure(configured)) {
    return failWith(configured.failure);
  }

  await sequential(activeTerms, async (active) => {
    await db.orm.public.AcademicTerm.where((x) =>
      x.id.eq(active.id)
    ).updateFirst({ status: "closed", updatedById: input.actorBigInt });

    input.closed.push(active.slug);
  });

  const activated = await db.orm.public.AcademicTerm.where((x) =>
    and(
      x.archivedAt.eq(null),
      x.id.eq(input.term.id),
      x.status.eq(input.term.status === "closed" ? "closed" : "upcoming")
    )
  ).updateAndCount({ status: "active", updatedById: input.actorBigInt });

  if (activated !== 1) {
    return failWith(
      cohortConflictError("The term changed. Reload and try again.")
    );
  }

  const events: AuditInput[] = [
    ...activeTerms.map((active) =>
      event({
        action: input.action,
        actorId: input.actorId,
        actorRole: input.actorRole,
        reason: input.reason,
        targetId: active.slug,
        targetType: "academic_term",
      })
    ),
    event({
      action: input.action,
      actorId: input.actorId,
      actorRole: input.actorRole,
      reason: input.reason,
      targetId: input.term.slug,
      targetType: "academic_term",
    }),
  ];

  const lockResult = await lockTermSettings(db, {
    actorBigInt: input.actorBigInt,
    actorId: input.actorId,
    actorRole: input.actorRole,
    reason: input.reason,
    term: input.term,
  });

  if (Result.isFailure(lockResult)) {
    return failWith(lockResult.failure);
  }

  const snapshotResult = await backfillPlacementSnapshots(db, {
    actorId: input.actorId,
    actorRole: input.actorRole,
    institutionId: input.term.institutionId,
  });

  if (Result.isFailure(snapshotResult)) {
    return failWith(snapshotResult.failure);
  }

  return Result.succeed({
    activated: [input.term.slug],
    closed: input.closed,
    events: [...events, ...lockResult.success.events],
    locked: lockResult.success.locked,
    snapshotted: snapshotResult.success,
  });
};

const loadEditableCohortContext: (
  db: Tx,
  input: { actorId: string; programId: string; termId: string }
) => Promise<
  Result.Result<
    {
      actor: UserRecord;
      program: ProgramRecord;
      setting: SettingRow | null;
      term: TermRecord;
    },
    CohortError
  >
> = async (db, input) => {
  await lockTermLifecycle(db);
  const actorResult = await findUser(db, input.actorId);

  if (Result.isFailure(actorResult)) {
    return failWith(actorResult.failure);
  }

  const termResult = await findTerm(db, input.termId);

  if (Result.isFailure(termResult)) {
    return failWith(termResult.failure);
  }

  const programResult = await findProgram(db, input.programId);

  if (Result.isFailure(programResult)) {
    return failWith(programResult.failure);
  }

  if (termResult.success.status !== "upcoming") {
    return failWith(
      cohortConflictError(
        "Cohort hour limits cannot be changed after the term starts."
      )
    );
  }

  const settingResult = await loadSetting(
    db,
    termResult.success.id,
    programResult.success.id
  );

  if (Result.isFailure(settingResult)) {
    return failWith(settingResult.failure);
  }

  if (
    settingResult.success !== null &&
    settingResult.success.lockedAt !== null
  ) {
    return failWith(
      cohortConflictError(
        "Locked cohort hours cannot be changed through an override, copy, reassignment or enrollment."
      )
    );
  }

  return Result.succeed({
    actor: actorResult.success,
    program: programResult.success,
    setting: settingResult.success,
    term: termResult.success,
  });
};

const loadCopyContext: (
  db: Tx,
  input: { sourceTermId: string; targetTermId: string }
) => Promise<
  Result.Result<
    {
      source: TermRecord;
      sourceSections: readonly {
        generatedName: string;
        programId: bigint;
        sectionIdentifier: string;
        yearLevel: number;
      }[];
      sourceSettings: readonly SettingRow[];
      target: TermRecord;
      targetSections: readonly {
        programId: bigint;
        sectionIdentifier: string;
        yearLevel: number;
      }[];
      targetSettings: readonly SettingRow[];
    },
    CohortError
  >
> = async (db, input) => {
  const sourceResult = await findTerm(db, input.sourceTermId);

  if (Result.isFailure(sourceResult)) {
    return failWith(sourceResult.failure);
  }

  const targetResult = await findTerm(db, input.targetTermId);

  if (Result.isFailure(targetResult)) {
    return failWith(targetResult.failure);
  }

  const source = sourceResult.success;
  const target = targetResult.success;

  if (target.status !== "upcoming" || target.archivedAt !== null) {
    return failWith(
      cohortConflictError(
        "Copy settings and sections only into an upcoming term."
      )
    );
  }

  if (source.institutionId !== target.institutionId) {
    return failWith(
      cohortConflictError("Copy a term only within the same institution.")
    );
  }

  const sourceSettings = await listSettings(db, source.id);

  if (Result.isFailure(sourceSettings)) {
    return failWith(sourceSettings.failure);
  }

  const targetSettings = await listSettings(db, target.id);

  if (Result.isFailure(targetSettings)) {
    return failWith(targetSettings.failure);
  }

  const sourceSections = await db.orm.public.Section.where((x) =>
    and(x.archivedAt.eq(null), x.termId.eq(source.id))
  ).all();

  const targetSections = await db.orm.public.Section.where((x) =>
    x.termId.eq(target.id)
  ).all();

  return Result.succeed({
    source,
    sourceSections,
    sourceSettings: sourceSettings.success,
    target,
    targetSections,
    targetSettings: targetSettings.success,
  });
};

const sectionKeyOf = (section: {
  programId: bigint;
  sectionIdentifier: string;
  yearLevel: number;
}) => `${section.programId}:${section.yearLevel}:${section.sectionIdentifier}`;

const settingUpsertDataFor = (setting: SettingRow, actorId: bigint) => ({
  creditCeilingHours: setting.creditCeilingHours,
  overrideById: setting.overrideById,
  overrideJustification: setting.overrideJustification,
  pefThresholdHours: setting.pefThresholdHours,
  requiredHours: setting.requiredHours,
  updatedById: actorId,
});

interface CopySettingsInput {
  actor: { id: bigint };
  sourceSettings: readonly SettingRow[];
  target: TermRecord;
  targetSettings: readonly SettingRow[];
  actorRole: string;
}

interface CopyProgram {
  abbreviation: string;
  id: bigint;
  requiredHoursDefault: number;
}

const defaultCopiedSettingData = (
  existing: SettingRow | undefined,
  program: CopyProgram,
  actorId: bigint
) => ({
  creditCeilingHours: existing?.creditCeilingHours ?? null,
  overrideById: existing?.overrideById ?? null,
  overrideJustification: existing?.overrideJustification ?? null,
  pefThresholdHours: existing?.pefThresholdHours ?? 1,
  requiredHours: existing?.requiredHours ?? program.requiredHoursDefault,
  updatedById: actorId,
});

const adviserOwnsCopiedLimits = async (
  db: Tx,
  input: CopySettingsInput,
  existing: SettingRow | undefined,
  hasSource: boolean
) => {
  if (!hasSource || existing === undefined || existing.overrideById === null) {
    return false;
  }

  if (input.actorRole !== "admin") {
    return false;
  }

  const owner = await db.orm.public.AdviserAssignment.where((x) =>
    and(
      x.programId.eq(existing.programId),
      x.status.eq("active"),
      x.termId.eq(input.target.id)
    )
  ).first();

  return owner !== null && owner.adviserId === existing.overrideById;
};

const copySettingForProgram: (
  db: Tx,
  input: CopySettingsInput,
  program: CopyProgram,
  source: SettingRow | undefined,
  existing: SettingRow | undefined
) => Promise<Result.Result<void, CohortError>> = async (
  db,
  input,
  program,
  source,
  existing
) => {
  if (existing !== undefined && existing.lockedAt !== null) {
    return source === undefined
      ? Result.succeed(undefined)
      : failWith(
          cohortConflictError(
            "Locked cohort hours cannot be changed through a term copy."
          )
        );
  }

  if (
    await adviserOwnsCopiedLimits(db, input, existing, source !== undefined)
  ) {
    return failWith(
      cohortConflictError(
        "The assigned Adviser owns these cohort limits. Ask the Adviser to update the copied values."
      )
    );
  }

  const data =
    source === undefined
      ? defaultCopiedSettingData(existing, program, input.actor.id)
      : settingUpsertDataFor(source, input.actor.id);

  await (existing === undefined
    ? db.orm.public.ProgramCohortSettings.create({
        ...data,
        createdById: input.actor.id,
        programId: program.id,
        slug: `${input.target.code}:${program.abbreviation}:${randomUUID()}`,
        termId: input.target.id,
      })
    : db.orm.public.ProgramCohortSettings.where((x) =>
        x.id.eq(existing.id)
      ).updateFirst(data));

  return Result.succeed(undefined);
};

const copySettingsIntoTarget: (
  db: Tx,
  input: CopySettingsInput
) => Promise<Result.Result<number, CohortError>> = async (db, input) => {
  const targetByProgram = new Map(
    input.targetSettings.map((setting) => [setting.programId, setting])
  );

  let copied = 0;

  const outcome = await sequentialResult(
    input.sourceSettings,
    async (setting) => {
      const result = await copySettingForProgram(
        db,
        input,
        {
          abbreviation: setting.program?.abbreviation ?? "",
          id: setting.programId,
          requiredHoursDefault: setting.requiredHours,
        },
        setting,
        targetByProgram.get(setting.programId)
      );

      if (Result.isSuccess(result)) {
        copied += 1;
      }

      return result;
    }
  );

  return Result.isFailure(outcome)
    ? failWith(outcome.failure)
    : Result.succeed(copied);
};

const copySectionsIntoTarget = async (
  db: Tx,
  input: {
    actorId: bigint;
    sourceSections: readonly {
      generatedName: string;
      programId: bigint;
      sectionIdentifier: string;
      yearLevel: number;
    }[];
    target: TermRecord;
    targetSections: readonly {
      programId: bigint;
      sectionIdentifier: string;
      yearLevel: number;
    }[];
  }
) => {
  const existing = new Set(input.targetSections.map(sectionKeyOf));
  let copied = 0;

  await sequential(input.sourceSections, async (section) => {
    if (existing.has(sectionKeyOf(section))) {
      return;
    }

    await db.orm.public.Section.create({
      createdById: input.actorId,
      generatedName: section.generatedName,
      programId: section.programId,
      sectionIdentifier: section.sectionIdentifier,
      slug: `${input.target.code}:${section.generatedName}:${randomUUID()}`,
      status: "active",
      termId: input.target.id,
      updatedById: input.actorId,
      yearLevel: section.yearLevel,
    });

    copied += 1;
  });

  return copied;
};

const lockedSettingForPlacement = async (
  db: Tx,
  placement: {
    enrollment: { termId: bigint } | null;
    programId: bigint;
  }
) => {
  if (placement.enrollment === null) {
    return null;
  }

  const setting = await db.orm.public.ProgramCohortSettings.where((x) =>
    and(
      x.programId.eq(placement.programId),
      x.termId.eq(placement.enrollment?.termId ?? -1n)
    )
  ).first();

  return setting === null || setting.lockedAt === null ? null : setting;
};

const excludedCountsFor = async (db: Tx, sourceTermId: bigint) => {
  const enrollments = await db.orm.public.Enrollment.where((x) =>
    x.termId.eq(sourceTermId)
  ).aggregate((a) => ({ total: a.count() }));

  const assignments = await db.orm.public.AdviserAssignment.where((x) =>
    x.termId.eq(sourceTermId)
  ).aggregate((a) => ({ total: a.count() }));

  const placements = await db.orm.public.Placement.where((x) =>
    x.enrollment.some((r) => r.termId.eq(sourceTermId))
  ).aggregate((a) => ({ total: a.count() }));

  const students = await db.orm.public.Enrollment.where((x) =>
    x.termId.eq(sourceTermId)
  )
    .distinct("studentId")
    .all();

  return {
    adviserAssignments: assignments.total,
    enrollments: enrollments.total,
    placements: placements.total,
    students: students.length,
  };
};

const previewSettingsFor = (
  sourceSettings: readonly SettingRow[],
  targetSettings: readonly SettingRow[]
) => {
  const targetByProgram = new Map(
    targetSettings.map((setting) => [setting.programId, setting])
  );

  return sourceSettings.map((source) => {
    const target = targetByProgram.get(source.programId);

    return {
      creditCeilingHours: source.creditCeilingHours,
      locked: target?.lockedAt !== null && target?.lockedAt !== undefined,
      overrideJustification: source.overrideJustification,
      pefThresholdHours: source.pefThresholdHours,
      programCode: source.program?.abbreviation ?? "",
      programId: source.program?.slug ?? "",
      requiredHours: source.requiredHours,
    };
  });
};

const previewSectionsFor = (
  sourceSections: readonly {
    generatedName: string;
    programId: bigint;
    sectionIdentifier: string;
    yearLevel: number;
  }[],
  targetSections: readonly {
    programId: bigint;
    sectionIdentifier: string;
    yearLevel: number;
  }[],
  programs: readonly { abbreviation: string; id: bigint }[]
) => {
  const existing = new Set(targetSections.map(sectionKeyOf));

  const abbreviationByProgram = new Map(
    programs.map((program) => [program.id, program.abbreviation])
  );

  return sourceSections.flatMap((section) =>
    existing.has(sectionKeyOf(section))
      ? []
      : [
          {
            generatedName: section.generatedName,
            programCode:
              abbreviationByProgram.get(section.programId) ??
              String(section.programId),
            sectionIdentifier: section.sectionIdentifier,
            yearLevel: section.yearLevel,
          },
        ]
  );
};

const nextActivationDue = <
  T extends {
    autoActivateAt: Date | null;
    id: bigint;
    startDate: string;
    status: string;
  },
>(
  terms: readonly T[],
  now: Date
) =>
  terms
    .filter(
      (term) =>
        term.status === "upcoming" &&
        term.autoActivateAt !== null &&
        term.autoActivateAt <= now
    )
    .toSorted((left, right) => {
      const leftTime = left.autoActivateAt?.getTime() ?? 0;
      const rightTime = right.autoActivateAt?.getTime() ?? 0;

      return (
        leftTime - rightTime ||
        new Date(left.startDate).getTime() -
          new Date(right.startDate).getTime() ||
        Number(left.id - right.id)
      );
    })[0];

const closeDueTerms = async (
  db: Tx,
  input: {
    actor: { id: bigint };
    actorId: string;
    actorRole: string;
    closed: string[];
    events: AuditInput[];
    now: Date;
    terms: readonly {
      autoCloseAt: Date | null;
      id: bigint;
      slug: string;
      status: string;
    }[];
  }
) => {
  const dueClosures = input.terms.filter(
    (term) =>
      term.status === "active" &&
      term.autoCloseAt !== null &&
      term.autoCloseAt <= input.now
  );

  await sequential(dueClosures, async (term) => {
    await db.orm.public.AcademicTerm.where((x) => x.id.eq(term.id)).updateFirst(
      { status: "closed", updatedById: input.actor.id }
    );

    input.closed.push(term.slug);
    input.events.push(
      event({
        action: "term.transition",
        actorId: input.actorId,
        actorRole: input.actorRole,
        reason: "Automatic closure at the scheduled time.",
        targetId: term.slug,
        targetType: "academic_term",
      })
    );
  });
};

const ensureAssignedProgramAdviser = async (
  db: Tx,
  input: { actorId: bigint; programId: bigint; termId: bigint }
) => {
  const assignment = await db.orm.public.AdviserAssignment.where((x) =>
    and(
      x.adviserId.eq(input.actorId),
      x.programId.eq(input.programId),
      x.sectionId.eq(null),
      x.status.eq("active"),
      x.termId.eq(input.termId)
    )
  ).first();

  return assignment === null
    ? failWith(
        cohortForbiddenError(
          "Only the assigned program Adviser can configure these cohort limits."
        )
      )
    : Result.succeed(undefined);
};

const adviserOverrideIssue = (
  setting: SettingRow | null,
  requiredHours: number,
  justification: string | null
) =>
  setting !== null &&
  setting.requiredHours !== requiredHours &&
  justification === null
    ? cohortValidationError([
        {
          field: "overrideJustification",
          message:
            "Enter a justification before overriding required hours for the program.",
        },
      ])
    : null;

const adviserUpdateDataFor = (
  setting: SettingRow | null,
  actorId: bigint,
  next: CohortHoursInput,
  justification: string | null
) => ({
  creditCeilingHours: next.creditCeilingHours,
  overrideById:
    justification === null ? (setting?.overrideById ?? null) : actorId,
  overrideJustification:
    justification ?? setting?.overrideJustification ?? null,
  pefThresholdHours: next.pefThresholdHours,
  requiredHours: next.requiredHours,
  updatedById: actorId,
});

const applyScheduledActivation: (
  db: Tx,
  input: {
    actor: UserRecord;
    actorId: string;
    actorRole: string;
    closed: string[];
    now: Date;
    terms: readonly TermRecord[];
  }
) => Promise<
  Result.Result<
    {
      activated: readonly string[];
      events: readonly AuditInput[];
      locked: number;
      snapshotted: number;
    },
    CohortError
  >
> = async (db, input) => {
  const firstDue = nextActivationDue(input.terms, input.now);

  if (firstDue === undefined) {
    const snapshotResult = await backfillPlacementSnapshots(db, {
      actorId: input.actorId,
      actorRole: input.actorRole,
    });

    return Result.isFailure(snapshotResult)
      ? failWith(snapshotResult.failure)
      : Result.succeed({
          activated: [],
          events: [],
          locked: 0,
          snapshotted: snapshotResult.success,
        } satisfies {
          activated: readonly string[];
          events: readonly AuditInput[];
          locked: number;
          snapshotted: number;
        });
  }

  const activation = await activateTerm(db, {
    action: "term.transition",
    activeTermPolicy: "replace",
    actorBigInt: input.actor.id,
    actorId: input.actorId,
    actorRole: input.actorRole,
    closed: input.closed,
    reason: "Automatic activation at the scheduled time.",
    term: firstDue,
  });

  return Result.isFailure(activation)
    ? failWith(activation.failure)
    : Result.succeed({
        activated: activation.success.activated,
        events: activation.success.events,
        locked: activation.success.locked,
        snapshotted: activation.success.snapshotted,
      });
};

const hasCohortSnapshot = (snapshot: PlacementCohortSnapshot) =>
  snapshot.pefThresholdHoursSnapshot !== null &&
  snapshot.creditCeilingHoursSnapshot !== null;

const prepareAdviserSettings: (
  input: {
    creditCeilingHours: number | null;
    overrideJustification?: string | null;
    pefThresholdHours: number;
    requiredHours?: number | null;
  },
  setting: SettingRow | null,
  program: ProgramRecord
) => Result.Result<
  { justification: string | null; next: CohortHoursInput },
  CohortError
> = (input, setting, program) => {
  const next = {
    creditCeilingHours: input.creditCeilingHours,
    pefThresholdHours: input.pefThresholdHours,
    requiredHours:
      input.requiredHours ??
      setting?.requiredHours ??
      program.requiredHoursDefault,
  };

  const invalid = validateCohortHours(next);

  if (invalid !== null) {
    return Result.fail(invalid);
  }

  const trimmed = input.overrideJustification?.trim();

  const justification =
    trimmed === undefined || trimmed === "" ? null : trimmed;

  const overrideIssue = adviserOverrideIssue(
    setting,
    next.requiredHours,
    justification
  );

  return overrideIssue === null
    ? Result.succeed({ justification, next })
    : Result.fail(overrideIssue);
};

const closeByOverride: (
  db: Tx,
  input: {
    actor: UserRecord;
    actorId: string;
    actorRole: string;
    note: string;
    term: TermRecord;
  }
) => Promise<
  Result.Result<AuditOutcome<ScheduledTransitionResult>, CohortError>
> = async (db, input) => {
  if (input.term.status !== "active") {
    return failWith(cohortConflictError("Only an active term can be closed."));
  }

  await db.orm.public.AcademicTerm.where((x) =>
    x.id.eq(input.term.id)
  ).updateFirst({ status: "closed", updatedById: input.actor.id });

  const snapshotResult = await backfillPlacementSnapshots(db, {
    actorId: input.actorId,
    actorRole: input.actorRole,
    institutionId: input.term.institutionId,
  });

  if (Result.isFailure(snapshotResult)) {
    return failWith(snapshotResult.failure);
  }

  return Result.succeed(
    audited(
      {
        activated: [],
        closed: [input.term.slug],
        lockedSettings: 0,
        snapshottedPlacements: snapshotResult.success,
      } satisfies ScheduledTransitionResult,
      [
        event({
          action: "term.override",
          actorId: input.actorId,
          actorRole: input.actorRole,
          reason: input.note,
          targetId: input.term.slug,
          targetType: "academic_term",
        }),
      ]
    )
  );
};

const schedulableTermConflict = (term: {
  archivedAt: Date | null;
  status: string;
}) => {
  if (
    term.status === "closed" ||
    term.status === "archived" ||
    term.archivedAt !== null
  ) {
    return cohortConflictError(
      "Schedule transitions only for an upcoming or active term."
    );
  }

  return null;
};

const createRepository: () => CohortSettingsRepositoryContract = () => ({
  getCohortSettings: (input) =>
    cohortDbCall<CohortSettingRecord | null>(
      "Could not read the cohort settings.",
      async (db) => {
        const termResult = await findTerm(db, input.termId);

        if (Result.isFailure(termResult)) {
          return failWith(termResult.failure);
        }

        const programResult = await findProgram(db, input.programId);

        if (Result.isFailure(programResult)) {
          return failWith(programResult.failure);
        }

        const settingResult = await loadSetting(
          db,
          termResult.success.id,
          programResult.success.id
        );

        if (Result.isFailure(settingResult)) {
          return failWith(settingResult.failure);
        }

        return Result.succeed(
          settingResult.success === null
            ? null
            : recordOf(settingResult.success)
        );
      }
    ),

  listCohortSettings: (input) =>
    cohortDbCall<readonly CohortSettingRecord[]>(
      "Could not read the cohort settings.",
      async (db) => {
        const termResult = await findTerm(db, input.termId);

        if (Result.isFailure(termResult)) {
          return failWith(termResult.failure);
        }

        const settingsResult = await listSettings(db, termResult.success.id);

        if (Result.isFailure(settingsResult)) {
          return failWith(settingsResult.failure);
        }

        return Result.succeed(settingsResult.success.map(recordOf));
      }
    ),

  setRequiredHours: (input) =>
    cohortDbCall<AuditOutcome<CohortSettingRecord>>(
      "Could not save the required hours.",
      async (db) => {
        const prepared = await loadEditableCohortContext(db, input);

        if (Result.isFailure(prepared)) {
          return failWith(prepared.failure);
        }

        const { actor, program, setting, term } = prepared.success;

        const next = {
          creditCeilingHours: setting?.creditCeilingHours ?? null,
          pefThresholdHours: setting?.pefThresholdHours ?? 1,
          requiredHours: input.requiredHours,
        };

        const invalid = validateCohortHours(next);

        if (invalid !== null) {
          return failWith(invalid);
        }

        const saved = await db.orm.public.ProgramCohortSettings.with(
          settingInclude
        ).upsert({
          create: {
            createdById: actor.id,
            creditCeilingHours: next.creditCeilingHours,
            pefThresholdHours: next.pefThresholdHours,
            programId: program.id,
            requiredHours: next.requiredHours,
            slug: `${term.code}:${program.abbreviation}:${randomUUID()}`,
            termId: term.id,
            updatedById: actor.id,
          },
          update: { requiredHours: next.requiredHours, updatedById: actor.id },
          conflictOn: ["termId", "programId"],
        });

        return Result.succeed(
          audited(recordOf(saved), [
            event({
              action: "program_cohort_settings.set_required_hours",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                creditCeilingHours: saved.creditCeilingHours,
                pefThresholdHours: saved.pefThresholdHours,
                requiredHours: saved.requiredHours,
                termCode: term.code,
              },
              reason:
                setting === null ? null : hoursDiff(setting, saved).join("; "),
              targetId: saved.slug,
              targetType: "program_cohort_settings",
            }),
          ])
        );
      }
    ),

  setAdviserCohortSettings: (input) =>
    cohortDbCall<AuditOutcome<CohortSettingRecord>>(
      "Could not save the cohort hour limits.",
      async (db) => {
        const prepared = await loadEditableCohortContext(db, input);

        if (Result.isFailure(prepared)) {
          return failWith(prepared.failure);
        }

        const { actor, program, setting, term } = prepared.success;

        const assigned = await ensureAssignedProgramAdviser(db, {
          actorId: actor.id,
          programId: program.id,
          termId: term.id,
        });

        if (Result.isFailure(assigned)) {
          return failWith(assigned.failure);
        }

        const preparedSettings = prepareAdviserSettings(
          input,
          setting,
          program
        );

        if (Result.isFailure(preparedSettings)) {
          return failWith(preparedSettings.failure);
        }

        const { justification, next } = preparedSettings.success;

        const saved = await db.orm.public.ProgramCohortSettings.with(
          settingInclude
        ).upsert({
          create: {
            createdById: actor.id,
            creditCeilingHours: next.creditCeilingHours,
            overrideById: justification === null ? null : actor.id,
            overrideJustification: justification,
            pefThresholdHours: next.pefThresholdHours,
            programId: program.id,
            requiredHours: next.requiredHours,
            slug: `${term.code}:${program.abbreviation}:${randomUUID()}`,
            termId: term.id,
            updatedById: actor.id,
          },
          update: adviserUpdateDataFor(setting, actor.id, next, justification),
          conflictOn: ["termId", "programId"],
        });

        const changes = setting === null ? [] : hoursDiff(setting, saved);

        return Result.succeed(
          audited(recordOf(saved), [
            event({
              action: "program_cohort_settings.set_adviser_limits",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                creditCeilingHours: saved.creditCeilingHours,
                overrideJustification: saved.overrideJustification,
                pefThresholdHours: saved.pefThresholdHours,
                requiredHours: saved.requiredHours,
                termCode: term.code,
              },
              reason: [changes.join("; "), justification]
                .filter((part) => part !== null && part !== "")
                .join(" | "),
              targetId: saved.slug,
              targetType: "program_cohort_settings",
            }),
          ])
        );
      }
    ),

  lockCohortSettings: (input) =>
    cohortDbCall<AuditOutcome<readonly CohortSettingRecord[]>>(
      "Could not lock the cohort settings.",
      async (db) => {
        await lockTermLifecycle(db);
        const actorResult = await findUser(db, input.actorId);

        if (Result.isFailure(actorResult)) {
          return failWith(actorResult.failure);
        }

        const termResult = await findTerm(db, input.termId);

        if (Result.isFailure(termResult)) {
          return failWith(termResult.failure);
        }

        const term = termResult.success;

        if (term.status !== "upcoming") {
          return failWith(
            cohortConflictError(
              "Cohort settings can only be locked before term start."
            )
          );
        }

        const lockedResult = await lockTermSettings(db, {
          actorBigInt: actorResult.success.id,
          actorId: input.actorId,
          actorRole: input.actorRole,
          reason: "Explicit pre-semester lock of all cohort hour limits.",
          term,
        });

        if (Result.isFailure(lockedResult)) {
          return failWith(lockedResult.failure);
        }

        const settingsResult = await listSettings(db, term.id);

        if (Result.isFailure(settingsResult)) {
          return failWith(settingsResult.failure);
        }

        return Result.succeed(
          audited(
            settingsResult.success.map(recordOf),
            lockedResult.success.events
          )
        );
      }
    ),

  previewTermCopy: (input) =>
    cohortDbCall<TermCopyPreview>(
      "Could not preview the term copy.",
      async (db) => {
        const context = await loadCopyContext(db, input);

        if (Result.isFailure(context)) {
          return failWith(context.failure);
        }

        const {
          source,
          sourceSections,
          sourceSettings,
          target,
          targetSections,
          targetSettings,
        } = context.success;

        const excluded = await excludedCountsFor(db, source.id);

        const programs = await db.orm.public.Program.where((x) =>
          and(
            x.archivedAt.eq(null),
            x.institutionId.eq(target.institutionId),
            x.status.eq("active")
          )
        )
          .orderBy([(x) => x.abbreviation.asc()])
          .all();

        return Result.succeed({
          excluded,
          sections: previewSectionsFor(
            sourceSections,
            targetSections,
            programs
          ),
          settings: previewSettingsFor(sourceSettings, targetSettings),
          sourceTermCode: source.code,
          targetTermCode: target.code,
        } satisfies TermCopyPreview);
      }
    ),

  copyTerm: (input) =>
    cohortDbCall<AuditOutcome<TermCopyResult>>(
      "Could not copy the term settings and sections.",
      async (db) => {
        await lockTermLifecycle(db);
        const actorResult = await findUser(db, input.actorId);

        if (Result.isFailure(actorResult)) {
          return failWith(actorResult.failure);
        }

        const context = await loadCopyContext(db, input);

        if (Result.isFailure(context)) {
          return failWith(context.failure);
        }

        const {
          source,
          sourceSections,
          sourceSettings,
          target,
          targetSections,
          targetSettings,
        } = context.success;

        const settingsOutcome = await copySettingsIntoTarget(db, {
          actor: actorResult.success,
          actorRole: input.actorRole,
          sourceSettings,
          target,
          targetSettings,
        });

        if (Result.isFailure(settingsOutcome)) {
          return failWith(settingsOutcome.failure);
        }

        const copiedSections = await copySectionsIntoTarget(db, {
          actorId: actorResult.success.id,
          sourceSections,
          target,
          targetSections,
        });

        const result = {
          copiedSections,
          copiedSettings: settingsOutcome.success,
        } satisfies TermCopyResult;

        return Result.succeed(
          audited(result, [
            event({
              action: "term.copy",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                copiedSections,
                copiedSettings: result.copiedSettings,
                sourceTerm: source.slug,
                targetTerm: target.slug,
              },
              reason: "Copied cohort settings and section structures only.",
              targetId: target.slug,
              targetType: "academic_term",
            }),
          ])
        );
      }
    ),

  scheduleTermTransitions: (input) =>
    cohortDbCall<AuditOutcome<TermScheduleRecord>>(
      "Could not save the term transition schedule.",
      async (db) => {
        await lockTermLifecycle(db);
        const actorResult = await findUser(db, input.actorId);

        if (Result.isFailure(actorResult)) {
          return failWith(actorResult.failure);
        }

        const termResult = await findTerm(db, input.termId);

        if (Result.isFailure(termResult)) {
          return failWith(termResult.failure);
        }

        const term = termResult.success;

        const conflict = schedulableTermConflict(term);

        if (conflict !== null) {
          return failWith(conflict);
        }

        const updated = await db.orm.public.AcademicTerm.where((x) =>
          x.id.eq(term.id)
        ).updateFirst({
          autoActivateAt: input.autoActivateAt,
          autoCloseAt: input.autoCloseAt,
          updatedById: actorResult.success.id,
        });

        if (updated === null) {
          return failWith(
            cohortConflictError("The term changed. Reload and try again.")
          );
        }

        const record: TermScheduleRecord = {
          autoActivateAt: updated.autoActivateAt,
          autoCloseAt: updated.autoCloseAt,
          code: updated.code,
          id: updated.slug,
          name: updated.name,
          state: updated.status === "upcoming" ? "planned" : updated.status,
        };

        return Result.succeed(
          audited(record, [
            event({
              action: "term.schedule",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                autoActivateAt: updated.autoActivateAt?.toISOString() ?? null,
                autoCloseAt: updated.autoCloseAt?.toISOString() ?? null,
              },
              targetId: updated.slug,
              targetType: "academic_term",
            }),
          ])
        );
      }
    ),

  runScheduledTransitions: (input) =>
    cohortDbCall<AuditOutcome<ScheduledTransitionResult>>(
      "Could not run the scheduled term transitions.",
      async (db) => {
        await lockTermLifecycle(db);
        const actorResult = await findUser(db, input.actorId);

        if (Result.isFailure(actorResult)) {
          return failWith(actorResult.failure);
        }

        const terms = await db.orm.public.AcademicTerm.where((x) =>
          x.archivedAt.eq(null)
        )
          .orderBy([(x) => x.startDate.asc(), (x) => x.id.asc()])
          .all();

        const events: AuditInput[] = [];
        const closed: string[] = [];

        await closeDueTerms(db, {
          actor: actorResult.success,
          actorId: input.actorId,
          actorRole: input.actorRole,
          closed,
          events,
          now: input.now,
          terms,
        });

        const activation = await applyScheduledActivation(db, {
          actor: actorResult.success,
          actorId: input.actorId,
          actorRole: input.actorRole,
          closed,
          now: input.now,
          terms,
        });

        if (Result.isFailure(activation)) {
          return failWith(activation.failure);
        }

        events.push(...activation.success.events);

        return Result.succeed(
          audited(
            {
              activated: activation.success.activated,
              closed,
              lockedSettings: activation.success.locked,
              snapshottedPlacements: activation.success.snapshotted,
            } satisfies ScheduledTransitionResult,
            events
          )
        );
      }
    ),

  overrideTermState: (input) =>
    cohortDbCall<AuditOutcome<ScheduledTransitionResult>>(
      "Could not apply the manual term override.",
      async (db) => {
        await lockTermLifecycle(db);
        const actorResult = await findUser(db, input.actorId);

        if (Result.isFailure(actorResult)) {
          return failWith(actorResult.failure);
        }

        const termResult = await findTerm(db, input.termId);

        if (Result.isFailure(termResult)) {
          return failWith(termResult.failure);
        }

        const actor = actorResult.success;
        const term = termResult.success;

        if (term.archivedAt !== null) {
          return failWith(
            cohortConflictError("Archived terms cannot be activated or closed.")
          );
        }

        if (input.state === "closed") {
          return await closeByOverride(db, {
            actor,
            actorId: input.actorId,
            actorRole: input.actorRole,
            note: input.note,
            term,
          });
        }

        const activation = await activateTerm(db, {
          action: "term.override",
          activeTermPolicy: "replace",
          actorBigInt: actor.id,
          actorId: input.actorId,
          actorRole: input.actorRole,
          closed: [],
          reason: input.note,
          term,
        });

        if (Result.isFailure(activation)) {
          return failWith(activation.failure);
        }

        return Result.succeed(
          audited(
            {
              activated: activation.success.activated,
              closed: activation.success.closed,
              lockedSettings: activation.success.locked,
              snapshottedPlacements: activation.success.snapshotted,
            } satisfies ScheduledTransitionResult,
            activation.success.events
          )
        );
      }
    ),

  snapshotPlacementCohort: (input) =>
    cohortDbCall<AuditOutcome<PlacementCohortSnapshot | null>>(
      "Could not snapshot the locked cohort hours.",
      async (db) => {
        const placement = isNumericId(input.placementId)
          ? await db.orm.public.Placement.where((x) =>
              x.id.eq(toBigIntId(input.placementId) ?? 0n)
            )
              .include("enrollment")
              .first()
          : await db.orm.public.Placement.where((x) =>
              x.slug.eq(input.placementId)
            )
              .include("enrollment")
              .first();

        if (placement === null) {
          return failWith(cohortNotFoundError("Placement not found."));
        }

        const current = {
          creditCeilingHoursSnapshot: placement.creditCeilingHoursSnapshot,
          pefThresholdHoursSnapshot: placement.pefThresholdHoursSnapshot,
          placementId: placement.slug,
          requiredHoursSnapshot: placement.requiredHoursSnapshot,
        } satisfies PlacementCohortSnapshot;

        if (hasCohortSnapshot(current)) {
          return Result.succeed(audited(current, []));
        }

        const setting = await lockedSettingForPlacement(db, placement);

        if (setting === null) {
          return Result.succeed(audited(current, []));
        }

        const invalid = validateCohortHours({
          creditCeilingHours: setting.creditCeilingHours,
          pefThresholdHours: setting.pefThresholdHours,
          requiredHours: setting.requiredHours,
        });

        if (invalid !== null) {
          return failWith(invalid);
        }

        await db.orm.public.Placement.where((x) =>
          x.id.eq(placement.id)
        ).updateFirst({
          creditCeilingHoursSnapshot: setting.creditCeilingHours,
          pefThresholdHoursSnapshot: setting.pefThresholdHours,
          requiredHoursSnapshot: setting.requiredHours,
        });

        const updated = {
          creditCeilingHoursSnapshot: setting.creditCeilingHours,
          pefThresholdHoursSnapshot: setting.pefThresholdHours,
          placementId: placement.slug,
          requiredHoursSnapshot: setting.requiredHours,
        } satisfies PlacementCohortSnapshot;

        return Result.succeed(
          audited(updated, [
            event({
              action: "placement.cohort_snapshot",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                creditCeilingHours: setting.creditCeilingHours,
                pefThresholdHours: setting.pefThresholdHours,
                requiredHours: setting.requiredHours,
              },
              reason: "Late entrant inherited the locked cohort hours.",
              targetId: placement.slug,
              targetType: "placement",
            }),
          ])
        );
      }
    ),
});

const repository = createRepository();

export const CohortSettingsRepositoryLive = Layer.succeed(
  CohortSettingsRepository,
  CohortSettingsRepository.of(repository)
);

export const withCohortSettingsRepository = <A, E, R>(
  effect: Effect.Effect<A, E, R>
) => effect.pipe(Effect.provide(CohortSettingsRepositoryLive));
