import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import type { Actor } from "@core/shared/actor";
import { mapTransactionFailure } from "@core/shared/transaction";
import { Context, Effect, Result } from "effect";

import { academicsForbiddenError } from "./academics-errors";
import { authorizeAcademics } from "./authorize";
import {
  cohortDatabaseError,
  cohortValidationError,
  validateCohortHours,
} from "./errors/cohort-errors";
import type { CohortError } from "./errors/cohort-errors";
import { AcademicsRepository } from "./ports/academics-repository";
import type { AuditOutcome } from "./ports/academics-repository";

export interface CohortSettingRecord {
  readonly creditCeilingHours: number | null;
  readonly id: string;
  readonly lockedAt: Date | null;
  readonly lockedById: string | null;
  readonly overrideById: string | null;
  readonly overrideJustification: string | null;
  readonly pefThresholdHours: number;
  readonly programCode: string;
  readonly programId: string;
  readonly requiredHours: number;
  readonly termCode: string;
  readonly termId: string;
}

export interface PlacementCohortSnapshot {
  readonly creditCeilingHoursSnapshot: number | null;
  readonly pefThresholdHoursSnapshot: number | null;
  readonly placementId: string;
  readonly requiredHoursSnapshot: number;
}

export interface TermCopySettingPreview {
  readonly creditCeilingHours: number | null;
  readonly locked: boolean;
  readonly overrideJustification: string | null;
  readonly pefThresholdHours: number;
  readonly programCode: string;
  readonly programId: string;
  readonly requiredHours: number;
}

export interface TermCopySectionPreview {
  readonly generatedName: string;
  readonly programCode: string;
  readonly sectionIdentifier: string;
  readonly yearLevel: number;
}

export interface TermCopyPreview {
  readonly excluded: {
    readonly adviserAssignments: number;
    readonly enrollments: number;
    readonly placements: number;
    readonly students: number;
  };
  readonly sections: readonly TermCopySectionPreview[];
  readonly settings: readonly TermCopySettingPreview[];
  readonly sourceTermCode: string;
  readonly targetTermCode: string;
}

export interface TermCopyResult {
  readonly copiedSections: number;
  readonly copiedSettings: number;
}

export interface TermScheduleRecord {
  readonly autoActivateAt: Date | null;
  readonly autoCloseAt: Date | null;
  readonly code: string;
  readonly id: string;
  readonly name: string;
  readonly state: string;
}

export interface ScheduledTransitionResult {
  readonly activated: readonly string[];
  readonly closed: readonly string[];
  readonly lockedSettings: number;
  readonly snapshottedPlacements: number;
}

export interface CohortSettingsRepositoryContract {
  readonly getCohortSettings: (input: {
    programId: string;
    termId: string;
  }) => Effect.Effect<CohortSettingRecord | null, CohortError>;
  readonly listCohortSettings: (input: {
    termId: string;
  }) => Effect.Effect<readonly CohortSettingRecord[], CohortError>;
  readonly setRequiredHours: (input: {
    actorId: string;
    actorRole: string;
    programId: string;
    requiredHours: number;
    termId: string;
  }) => Effect.Effect<AuditOutcome<CohortSettingRecord>, CohortError>;
  readonly setAdviserCohortSettings: (input: {
    actorId: string;
    actorRole: string;
    adviserId: string;
    creditCeilingHours: number | null;
    overrideJustification?: string | null;
    pefThresholdHours: number;
    programId: string;
    requiredHours: number | null;
    termId: string;
  }) => Effect.Effect<AuditOutcome<CohortSettingRecord>, CohortError>;
  readonly lockCohortSettings: (input: {
    actorId: string;
    actorRole: string;
    termId: string;
  }) => Effect.Effect<
    AuditOutcome<readonly CohortSettingRecord[]>,
    CohortError
  >;
  readonly previewTermCopy: (input: {
    sourceTermId: string;
    targetTermId: string;
  }) => Effect.Effect<TermCopyPreview, CohortError>;
  readonly copyTerm: (input: {
    actorId: string;
    actorRole: string;
    sourceTermId: string;
    targetTermId: string;
  }) => Effect.Effect<AuditOutcome<TermCopyResult>, CohortError>;
  readonly scheduleTermTransitions: (input: {
    actorId: string;
    actorRole: string;
    autoActivateAt: Date | null;
    autoCloseAt: Date | null;
    termId: string;
  }) => Effect.Effect<AuditOutcome<TermScheduleRecord>, CohortError>;
  readonly runScheduledTransitions: (input: {
    actorId: string;
    actorRole: string;
    now: Date;
  }) => Effect.Effect<AuditOutcome<ScheduledTransitionResult>, CohortError>;
  readonly overrideTermState: (input: {
    actorId: string;
    actorRole: string;
    note: string;
    state: "active" | "closed";
    termId: string;
  }) => Effect.Effect<AuditOutcome<ScheduledTransitionResult>, CohortError>;
  readonly snapshotPlacementCohort: (input: {
    actorId: string;
    actorRole: string;
    placementId: string;
  }) => Effect.Effect<
    AuditOutcome<PlacementCohortSnapshot | null>,
    CohortError
  >;
}

export class CohortSettingsRepository extends Context.Service<
  CohortSettingsRepository,
  CohortSettingsRepositoryContract
>()("catalyst-v2/academics/CohortSettingsRepository") {}

const recordCohortAudits = (events: readonly AuditInput[]) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError(() =>
          cohortDatabaseError("Could not record the audit event.")
        )
      ),
    { discard: true }
  );

export const inCohortTransaction = <A, R>(
  reason: string,
  effect: Effect.Effect<AuditOutcome<A>, CohortError, R>
) =>
  mapTransactionFailure(
    effect.pipe(
      Effect.flatMap((outcome) =>
        Effect.as(recordCohortAudits(outcome.auditEvents), outcome.value)
      )
    ),
    () => cohortDatabaseError(reason)
  );

const auditRejectedAttempt = (input: {
  action: string;
  actor: Actor;
  reason: string;
  targetId: string;
  targetType: string;
}) =>
  recordAuditEvent({
    action: input.action,
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    outcome: "failed",
    reason: input.reason,
    targetId: input.targetId,
    targetType: input.targetType,
  }).pipe(
    Effect.mapError(() =>
      cohortDatabaseError("Could not record the audit event.")
    ),
    Effect.asVoid
  );

export const withRejectionAudit = <A, R>(
  effect: Effect.Effect<A, CohortError, R>,
  input: {
    action: string;
    actor: Actor;
    targetId: string;
    targetType: string;
  }
) =>
  effect.pipe(
    Effect.tapError((cause) => {
      if (cause.code === "VALIDATION" || cause.code === "CONFLICT") {
        return auditRejectedAttempt({ ...input, reason: cause.message });
      }

      return Effect.void;
    })
  );

const parseScheduleDate = (value: string | null) => {
  if (value === null || value.trim() === "") {
    return { date: null, valid: true };
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? { date: null, valid: false }
    : { date, valid: true };
};

export const validateCohortSchedule: (input: {
  autoActivateAt: string | null;
  autoCloseAt: string | null;
}) => Result.Result<
  { autoActivateAt: Date | null; autoCloseAt: Date | null },
  CohortError
> = (input) => {
  const activate = parseScheduleDate(input.autoActivateAt);
  const close = parseScheduleDate(input.autoCloseAt);
  const issues = [];

  if (!activate.valid) {
    issues.push({
      field: "autoActivateAt" as const,
      message: "Enter a valid automatic activation date and time.",
    });
  }

  if (!close.valid) {
    issues.push({
      field: "autoCloseAt" as const,
      message: "Enter a valid automatic closure date and time.",
    });
  }

  if (
    activate.date !== null &&
    close.date !== null &&
    activate.date > close.date
  ) {
    issues.push({
      field: "autoCloseAt" as const,
      message: "Automatic closure cannot occur before automatic activation.",
    });
  }

  return issues.length === 0
    ? Result.succeed({
        autoActivateAt: activate.date,
        autoCloseAt: close.date,
      })
    : Result.fail(cohortValidationError(issues));
};

const forbidNonCohortRole = Effect.fn("academics.forbidNonCohortRole")(
  function* forbidNonCohortRole(actor: Actor) {
    if (actor.role !== "admin" && actor.role !== "adviser") {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    return true;
  }
);

export const getCohortSettings = Effect.fn("academics.getCohortSettings")(
  function* getCohortSettings(input: {
    actor: Actor;
    programId: string;
    termId: string;
  }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "term",
      targetId: input.termId,
      targetType: "academic_term",
    });
    yield* forbidNonCohortRole(input.actor);
    const repository = yield* CohortSettingsRepository;

    const setting = yield* repository.getCohortSettings({
      programId: input.programId,
      termId: input.termId,
    });

    if (input.actor.role === "admin") {
      return setting;
    }

    const academicsRepository = yield* AcademicsRepository;

    const scope = yield* academicsRepository.adviserScopeFor(
      input.actor.userId
    );

    const programCode = setting === null ? input.programId : setting.programId;
    const termCode = setting === null ? input.termId : setting.termId;

    const allowed = scope.some(
      (key) => key.programCode === programCode && key.termCode === termCode
    );

    if (!allowed) {
      return yield* academicsForbiddenError("adviser_scope_denied");
    }

    return setting;
  }
);

export const listCohortSettings = Effect.fn("academics.listCohortSettings")(
  function* listCohortSettings(input: { actor: Actor; termId: string }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "term",
      targetId: input.termId,
      targetType: "academic_term",
    });
    yield* forbidNonCohortRole(input.actor);
    const repository = yield* CohortSettingsRepository;

    const settings = yield* repository.listCohortSettings({
      termId: input.termId,
    });

    if (input.actor.role === "admin") {
      return settings;
    }

    const academicsRepository = yield* AcademicsRepository;

    const scope = yield* academicsRepository.adviserScopeFor(
      input.actor.userId
    );

    const allowed = new Set(
      scope.map((key) => `${key.programCode}::${key.termCode}`)
    );

    return settings.filter((setting) =>
      allowed.has(`${setting.programId}::${setting.termId}`)
    );
  }
);

export const setRequiredHours = Effect.fn("academics.setRequiredHours")(
  function* setRequiredHours(input: {
    actor: Actor;
    programId: string;
    requiredHours: number;
    termId: string;
  }) {
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "course",
      targetId: input.programId,
      targetType: "program",
    });

    const invalid = validateCohortHours({
      creditCeilingHours: null,
      pefThresholdHours: 1,
      requiredHours: input.requiredHours,
    });

    if (invalid !== null) {
      return yield* invalid;
    }

    const repository = yield* CohortSettingsRepository;

    return yield* withRejectionAudit(
      inCohortTransaction(
        "Could not save the required hours.",
        repository.setRequiredHours({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          programId: input.programId,
          requiredHours: input.requiredHours,
          termId: input.termId,
        })
      ),
      {
        action: "program_cohort_settings.set_required_hours",
        actor: input.actor,
        targetId: input.programId,
        targetType: "program_cohort_settings",
      }
    );
  }
);

export const setAdviserCohortSettings = Effect.fn(
  "academics.setAdviserCohortSettings"
)(function* setAdviserCohortSettings(input: {
  actor: Actor;
  creditCeilingHours: number | null;
  overrideJustification?: string | null;
  pefThresholdHours: number;
  programId: string;
  requiredHours?: number | null;
  termId: string;
}) {
  yield* authorizeAcademics({
    action: "update",
    actor: input.actor,
    resource: "program_hours_target",
    targetId: input.programId,
    targetType: "program",
  });

  const repository = yield* CohortSettingsRepository;

  return yield* withRejectionAudit(
    inCohortTransaction(
      "Could not save the cohort hour limits.",
      repository.setAdviserCohortSettings({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        adviserId: input.actor.userId,
        creditCeilingHours: input.creditCeilingHours,
        overrideJustification: input.overrideJustification ?? null,
        pefThresholdHours: input.pefThresholdHours,
        programId: input.programId,
        requiredHours: input.requiredHours ?? null,
        termId: input.termId,
      })
    ),
    {
      action: "program_cohort_settings.set_adviser_limits",
      actor: input.actor,
      targetId: input.programId,
      targetType: "program_cohort_settings",
    }
  );
});

export const lockCohortSettings = Effect.fn("academics.lockCohortSettings")(
  function* lockCohortSettings(input: { actor: Actor; termId: string }) {
    yield* authorizeAcademics({
      action: "state",
      actor: input.actor,
      resource: "term",
      targetId: input.termId,
      targetType: "academic_term",
    });
    const repository = yield* CohortSettingsRepository;

    return yield* withRejectionAudit(
      inCohortTransaction(
        "Could not lock the cohort settings.",
        repository.lockCohortSettings({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          termId: input.termId,
        })
      ),
      {
        action: "program_cohort_settings.lock",
        actor: input.actor,
        targetId: input.termId,
        targetType: "program_cohort_settings",
      }
    );
  }
);

export const snapshotPlacementCohort = Effect.fn(
  "academics.snapshotPlacementCohort"
)(function* snapshotPlacementCohort(input: {
  actor: Actor;
  placementId: string;
}) {
  yield* authorizeAcademics({
    action: "state",
    actor: input.actor,
    resource: "term",
    targetType: "academic_term",
  });
  const repository = yield* CohortSettingsRepository;

  return yield* inCohortTransaction(
    "Could not snapshot the locked cohort hours.",
    repository.snapshotPlacementCohort({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      placementId: input.placementId,
    })
  );
});
