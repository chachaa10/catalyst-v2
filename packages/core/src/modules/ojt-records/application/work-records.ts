import { queueRepresentativeNotice } from "@core/modules/notifications/notifications.public";
import { manilaDateOnly } from "@core/modules/ojt-records/domain/time-calendar";
import {
  computePlacementCredit,
  moaProposalKindSchema,
  moaProposalDecisionSchema,
  overtimeDecisionSchema,
  placementIsClosed,
  recordingBlockedMessage,
  recordingBlockedReason,
} from "@core/modules/ojt-records/domain/work-eligibility";
import type { PlacementCreditSummary as PlacementCreditCalculation } from "@core/modules/ojt-records/domain/work-eligibility";
import { readInitialRequirementsClearance } from "@core/modules/requirements/requirements.public";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Schema } from "effect";

import { recordOjtAudits, queueOjtStudentNotices } from "./ojt-event-recording";
import { authorizeOjtRecords as authorize } from "./ojt-records-authorize";
import {
  ojtRecordsConflictError,
  ojtRecordsDatabaseError,
  ojtRecordsForbiddenError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "./ojt-records-errors";
import { WorkRecordsRepository } from "./ports/work-records-repository";
import type {
  LedgerDepartmentPeriod,
  LedgerPlacementFacts,
  MoaCoverageRow,
  MoaCoverageStatusRow,
  MoaProposalRow,
  MoaProposalStatusRow,
  OvertimeAuthorizationRow,
  PlacementCreditFactRow,
  PlacementHoldRow,
  SharedMoaCoverageRow,
  StoredPlacementLedger,
  WorkPlacementContext,
} from "./ports/work-records-repository";
import { inOjtRecordsTransaction } from "./transaction";
import {
  loadWorkPlacement,
  requireAdviserPlacement,
  requireStudentPlacement,
} from "./work-records-auth";

const requireOpenPlacement = (placement: WorkPlacementContext) =>
  placementIsClosed(placement.status)
    ? Effect.fail(
        ojtRecordsConflictError("recording_blocked", {
          status: "placement_closed",
        })
      )
    : Effect.void;

const effectForEach = Effect.forEach;

const trimmed = (value: string | null | undefined) => (value ?? "").trim();

const nullableText = (value: string | null | undefined) => {
  const text = trimmed(value);

  return text.length > 0 ? text : null;
};

const validDateOrder = (from: string, until: string | null) => {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(from)) {
    return false;
  }

  if (until === null) {
    return true;
  }

  return /^\d{4}-\d{2}-\d{2}$/u.test(until) && until >= from;
};

const normalizeWorkplace = (value: string) =>
  value.trim().toLowerCase().replaceAll(/\s+/gu, " ");

export const workplaceScopeOf = (placement: {
  readonly branchName: string | null;
  readonly companyName: string;
}) => placement.branchName ?? placement.companyName;

export const workplaceMatchesPlacement = (
  workplace: string,
  placement: {
    readonly branchName: string | null;
    readonly companyName: string;
  }
) => {
  const candidate = normalizeWorkplace(workplace);

  return (
    candidate.length > 0 &&
    (candidate === normalizeWorkplace(placement.branchName ?? "") ||
      candidate === normalizeWorkplace(placement.companyName))
  );
};

const idempotencyKeySchema = Schema.NullOr(
  Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(120)
    )
  )
);

const normalizeIdempotencyKey = (value: string | null | undefined) =>
  Effect.gen(function* normalizeIdempotencyKeyEffect() {
    const key = nullableText(value);

    if (key === null) {
      return null;
    }

    return yield* Schema.decodeEffect(idempotencyKeySchema)(key).pipe(
      Effect.mapError(() =>
        ojtRecordsValidationError("reason_too_short", {
          field: "idempotencyKey",
        })
      )
    );
  });

const ledgerPeriodSchema = Schema.Struct({
  department: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(160)
    )
  ),
  endedOn: Schema.NullOr(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u))
    )
  ),
  notes: Schema.NullOr(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(1000))
    )
  ),
  startedOn: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u))
  ),
});

const ledgerInputSchema = Schema.Struct({
  departmentPeriods: Schema.Array(ledgerPeriodSchema).pipe(
    Schema.check(Schema.isMaxLength(20))
  ),
  privateDetails: Schema.NullOr(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(4000))
    )
  ),
});

const summaryOf = (
  placement: WorkPlacementContext,
  credit: PlacementCreditCalculation
) => {
  const target = credit.remainingMinutes;

  return {
    actualMinutes: credit.actualRenderedMinutes,
    actualRenderedMinutes: credit.actualRenderedMinutes,
    approvedMinutes: credit.approvedRenderedMinutes,
    approvedOvertimeMinutes: credit.approvedOvertimeMinutes,
    approvedRenderedMinutes: credit.approvedRenderedMinutes,
    authorizedOvertimeMinutes: credit.authorizedOvertimeMinutes,
    carryOverMinutes: placement.carryOverMinutes,
    creditCeilingMinutes:
      placement.creditCeilingHoursSnapshot === null
        ? null
        : placement.creditCeilingHoursSnapshot * 60,
    creditWithheldMinutes: credit.creditWithheldMinutes,
    deniedOvertimeMinutes: credit.deniedOvertimeMinutes,
    excessMinutes: credit.excessOverTargetMinutes,
    excessOverTargetMinutes: credit.excessOverTargetMinutes,
    officialMinutes: credit.officialMinutes,
    pefThresholdMinutes:
      placement.pefThresholdHoursSnapshot === null
        ? null
        : placement.pefThresholdHoursSnapshot * 60,
    pefUnlocked: credit.pefUnlocked,
    pendingOvertimeMinutes: credit.pendingOvertimeMinutes,
    progressPercent: credit.progressPercent,
    regularApprovedMinutes: credit.regularApprovedMinutes,
    regularMinutes: credit.regularApprovedMinutes,
    remainingMinutes: target,
    targetMinutes:
      placement.requiredHoursSnapshot > 0
        ? placement.requiredHoursSnapshot * 60
        : null,
    verifiedMinutes: credit.verifiedMinutes,
  };
};

const creditFactsInput = (facts: PlacementCreditFactRow) => ({
  carryOverMinutes: facts.carryOverMinutes,
  creditCeilingMinutes: facts.creditCeilingMinutes,
  dailyLimitMinutes: facts.dailyLimitMinutes,
  initialRequirementsCleared: facts.initialRequirementsCleared,
  moaCoverageConfirmed: facts.moaCoverageConfirmed,
  overtimeAuthorizations: facts.overtimeAuthorizations,
  pefAttained: facts.pefAttained === true,
  pefThresholdMinutes: facts.pefThresholdMinutes,
  targetMinutes: facts.targetMinutes,
  timeRecords: facts.timeRecords,
});

const creditSummaryOf = (
  placement: WorkPlacementContext,
  facts: PlacementCreditFactRow
) => summaryOf(placement, computePlacementCredit(creditFactsInput(facts)));

export type WorkCreditSummaryView = ReturnType<typeof summaryOf>;

export type PlacementCreditSummary = WorkCreditSummaryView;

export const confirmMoaCoverage = Effect.fn("ojt-records.confirmMoaCoverage")(
  function* confirmMoaCoverage(input: {
    actor: Actor;
    agreementReference?: string | null;
    companyId?: string | null;
    coveredFrom: string;
    coveredProgramId?: string | null;
    coveredUntil?: string | null;
    coveredWorkplace?: string | null;
    documentId?: string | null;
    notes?: string | null;
    placementId: string;
    notarized?: boolean;
    proposalId?: string | null;
    sharedAgreementId?: string | null;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "moa",
      targetId: input.placementId,
      targetType: "placement",
    });
    const repository = yield* WorkRecordsRepository;
    const placement = yield* loadWorkPlacement(repository, input.placementId);
    yield* requireAdviserPlacement(repository, placement, input.actor);
    yield* requireOpenPlacement(placement);

    const coveredFrom = input.coveredFrom.trim();
    const coveredUntil = nullableText(input.coveredUntil);
    const agreementReference = nullableText(input.agreementReference);
    const documentId = nullableText(input.documentId);
    const notes = nullableText(input.notes);
    const proposalId = nullableText(input.proposalId);
    const sharedAgreementId = nullableText(input.sharedAgreementId);

    if (input.notarized === false) {
      return yield* ojtRecordsValidationError("moa_notarized_required");
    }

    if (!validDateOrder(coveredFrom, coveredUntil)) {
      return yield* ojtRecordsValidationError(
        coveredFrom.length === 0
          ? "moa_covered_from_required"
          : "moa_covered_until_before_from"
      );
    }

    if (
      documentId === null &&
      sharedAgreementId === null &&
      proposalId === null
    ) {
      return yield* ojtRecordsValidationError(
        "moa_reference_or_document_required"
      );
    }

    const companyId = nullableText(input.companyId) ?? placement.companyId;

    if (companyId !== placement.companyId) {
      return yield* ojtRecordsConflictError("moa_coverage_invalid", {
        status: "coverage_company_mismatch",
      });
    }

    const coveredProgramId =
      nullableText(input.coveredProgramId) ?? placement.programId;

    if (coveredProgramId !== placement.programId) {
      return yield* ojtRecordsConflictError("moa_coverage_invalid", {
        status: "coverage_program_mismatch",
      });
    }

    const requestedWorkplace = nullableText(input.coveredWorkplace);

    if (
      requestedWorkplace !== null &&
      !workplaceMatchesPlacement(requestedWorkplace, placement)
    ) {
      return yield* ojtRecordsConflictError("moa_coverage_invalid", {
        status: "coverage_workplace_mismatch",
      });
    }

    const coveredWorkplace = workplaceScopeOf(placement);

    if (
      placement.officialStartDate !== null &&
      coveredUntil !== null &&
      coveredUntil < placement.officialStartDate
    ) {
      return yield* ojtRecordsConflictError("moa_coverage_invalid", {
        status: "coverage_expired_at_start",
      });
    }

    const saved = yield* inOjtRecordsTransaction(
      "confirm_moa_coverage",
      Effect.gen(function* confirmCoverageEffect() {
        const row = yield* repository.createMoaCoverage({
          agreementReference,
          companyId,
          coveredFrom,
          coveredProgramId,
          coveredUntil,
          coveredWorkplace,
          documentId,
          notes,
          notarized: true,
          placementId: placement.placementId,
          proposalId,
          sharedAgreementId,
          verifiedById: input.actor.userId,
        });

        yield* recordOjtAudits(
          [
            {
              action: "moa.coverage_confirm",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: {
                agreementReference,
                coveredFrom,
                coveredUntil,
                placementId: placement.slug,
                proposalId: row.proposalId,
                sharedAgreementId: row.sharedAgreementId,
                verifiedById: input.actor.userId,
              },
              outcome: "done",
              targetId: placement.slug,
              targetType: "placement",
            },
          ],
          "confirm_moa_coverage"
        );

        yield* queueOjtStudentNotices(
          [
            {
              recipient: {
                email: placement.studentEmail,
                userId: placement.studentId,
              },
              relatedId: placement.slug,
              relatedType: "placement",
              template: "student_moa_coverage_confirmed",
              variables: {
                coveredFrom,
                coveredUntil: coveredUntil ?? "until further notice",
              },
            },
          ],
          "confirm_moa_coverage"
        );

        yield* reconcilePlacementCreditRelease({
          actor: input.actor,
          placementId: placement.slug,
        });

        return row;
      })
    );

    return saved;
  }
);

const moaCoverageStatusOf = (row: MoaCoverageRow) =>
  ({
    agreementReference: row.agreementReference,
    coveredFrom: row.coveredFrom,
    coveredProgramId: row.coveredProgramId,
    coveredUntil: row.coveredUntil,
    coveredWorkplace: row.coveredWorkplace,
    isActive: row.isActive,
    notarized: row.notarized,
    slug: row.slug,
  }) satisfies MoaCoverageStatusRow;

export const listMoaCoverages = Effect.fn("ojt-records.listMoaCoverages")(
  function* listMoaCoverages(input: { actor: Actor; placementId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "moa",
      targetId: input.placementId,
      targetType: "placement",
    });

    if (
      input.actor.role !== "student" &&
      input.actor.role !== "adviser" &&
      input.actor.role !== "auditor"
    ) {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    const repository = yield* WorkRecordsRepository;
    const placement = yield* loadWorkPlacement(repository, input.placementId);

    if (input.actor.role === "student") {
      yield* requireStudentPlacement(placement, input.actor);
    } else if (input.actor.role === "adviser") {
      yield* requireAdviserPlacement(repository, placement, input.actor);
    }

    const rows = yield* repository.listMoaCoverages(placement.placementId);

    if (input.actor.role === "auditor") {
      return rows.map(moaCoverageStatusOf);
    }

    return rows;
  }
);

interface WorkPage {
  limit?: number | null;
  offset?: number;
}

const workPage = ({ limit, offset }: WorkPage) => ({
  limit:
    limit !== undefined &&
    limit !== null &&
    Number.isInteger(limit) &&
    limit > 0
      ? Math.min(limit, 100)
      : 100,
  offset:
    offset !== undefined && Number.isSafeInteger(offset) && offset > 0
      ? offset
      : 0,
});

export const listSharedMoaCoverages = Effect.fn(
  "ojt-records.listSharedMoaCoverages"
)(function* listSharedMoaCoverages(
  input: WorkPage & {
    actor: Actor;
    agreementReference?: string | null;
  }
) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "moa",
    targetType: "moa",
  });

  if (input.actor.role !== "adviser") {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  const repository = yield* WorkRecordsRepository;

  return (yield* repository.listSharedMoaCoverages({
    adviserId: input.actor.userId,
    agreementReference: nullableText(input.agreementReference),
    ...workPage(input),
  })) satisfies SharedMoaCoverageRow[];
});

export const submitMoaProposal = Effect.fn("ojt-records.submitMoaProposal")(
  function* submitMoaProposal(input: {
    actor: Actor;
    agreementReference?: string | null;
    documentId?: string | null;
    kind: typeof moaProposalKindSchema.Type;
    placementId: string;
    terms: string;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "moa",
      targetId: input.placementId,
      targetType: "placement",
    });

    if (input.actor.role !== "student") {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    const repository = yield* WorkRecordsRepository;
    const placement = yield* loadWorkPlacement(repository, input.placementId);
    yield* requireStudentPlacement(placement, input.actor);
    yield* requireOpenPlacement(placement);

    const kind = yield* Schema.decodeEffect(moaProposalKindSchema)(
      input.kind
    ).pipe(
      Effect.mapError(() =>
        ojtRecordsValidationError("reason_too_short", { field: "kind" })
      )
    );

    const terms = input.terms.trim();

    if (terms.length === 0 || terms.length > 20_000) {
      return yield* ojtRecordsValidationError("reason_too_short", {
        field: "terms",
      });
    }

    const agreementReference = nullableText(input.agreementReference);
    const documentId = nullableText(input.documentId);

    return yield* inOjtRecordsTransaction(
      "create_moa_coverage",
      Effect.gen(function* submitMoaProposalEffect() {
        const row = yield* repository.createMoaProposal({
          agreementReference,
          documentId,
          kind,
          placementId: placement.placementId,
          studentId: placement.studentId,
          terms,
        });

        yield* recordOjtAudits(
          [
            {
              action: "moa.proposal_submit",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: {
                agreementReference,
                documentId: row.documentId,
                kind: row.kind,
                placementId: placement.slug,
                proposalId: row.slug,
              },
              outcome: "done",
              targetId: placement.slug,
              targetType: "placement",
            },
          ],
          "create_moa_coverage"
        );

        return row;
      })
    );
  }
);

const moaProposalStatusOf = (row: MoaProposalRow) =>
  ({
    agreementReference: row.agreementReference,
    createdAt: row.createdAt,
    id: row.id,
    kind: row.kind,
    reviewedAt: row.reviewedAt,
    slug: row.slug,
    status: row.status,
  }) satisfies MoaProposalStatusRow;

export const listMoaProposals = Effect.fn("ojt-records.listMoaProposals")(
  function* listMoaProposals(input: { actor: Actor; placementId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "moa",
      targetId: input.placementId,
      targetType: "placement",
    });

    if (
      input.actor.role !== "student" &&
      input.actor.role !== "adviser" &&
      input.actor.role !== "auditor"
    ) {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    const repository = yield* WorkRecordsRepository;
    const placement = yield* loadWorkPlacement(repository, input.placementId);

    if (input.actor.role === "student") {
      yield* requireStudentPlacement(placement, input.actor);
    } else if (input.actor.role === "adviser") {
      yield* requireAdviserPlacement(repository, placement, input.actor);
    }

    const rows = yield* repository.listMoaProposals(placement.placementId);

    if (input.actor.role === "auditor") {
      return rows.map(moaProposalStatusOf);
    }

    return rows;
  }
);

export const reviewMoaProposal = Effect.fn("ojt-records.reviewMoaProposal")(
  function* reviewMoaProposal(input: {
    actor: Actor;
    decision: typeof moaProposalDecisionSchema.Type;
    placementId: string;
    proposalId: string;
    reason?: string | null;
  }) {
    yield* authorize({
      action: "decide",
      actor: input.actor,
      resource: "moa",
      targetId: input.placementId,
      targetType: "placement",
    });
    const repository = yield* WorkRecordsRepository;
    const placement = yield* loadWorkPlacement(repository, input.placementId);
    yield* requireAdviserPlacement(repository, placement, input.actor);
    yield* requireOpenPlacement(placement);

    const decision = yield* Schema.decodeEffect(moaProposalDecisionSchema)(
      input.decision
    ).pipe(
      Effect.mapError(() =>
        ojtRecordsValidationError("reason_too_short", { field: "decision" })
      )
    );

    const reason = nullableText(input.reason);

    if (decision === "reject" && reason === null) {
      return yield* ojtRecordsValidationError("reason_too_short", {
        field: "reason",
      });
    }

    return yield* inOjtRecordsTransaction(
      "review_moa_proposal",
      Effect.gen(function* reviewMoaProposalEffect() {
        const row = yield* repository.reviewMoaProposal({
          decision,
          placementId: placement.placementId,
          proposalSlug: input.proposalId.trim(),
          reason,
          reviewedById: input.actor.userId,
        });

        yield* recordOjtAudits(
          [
            {
              action: "moa.proposal_review",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: {
                decision,
                kind: row.kind,
                placementId: placement.slug,
                proposalId: row.slug,
              },
              outcome: "done",
              reason,
              targetId: placement.slug,
              targetType: "placement",
            },
          ],
          "review_moa_proposal"
        );

        yield* queueOjtStudentNotices(
          [
            {
              recipient: {
                email: placement.studentEmail,
                userId: placement.studentId,
              },
              relatedId: placement.slug,
              relatedType: "placement",
              template: "student_moa_proposal_reviewed",
              variables: {
                kind: row.kind === "revision" ? "revision" : "company terms",
                reason: reason ?? "No reason recorded.",
                status: row.status,
              },
            },
          ],
          "review_moa_proposal"
        );

        return row;
      })
    );
  }
);

export const createPlacementHold = Effect.fn("ojt-records.createPlacementHold")(
  function* createPlacementHold(input: {
    actor: Actor;
    endsOn?: string | null;
    idempotencyKey?: string | null;
    placementId: string;
    reason: string;
    source: "school" | "company";
    startsOn: string;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "placement_hold",
      targetId: input.placementId,
      targetType: "placement",
    });
    const repository = yield* WorkRecordsRepository;
    const placement = yield* loadWorkPlacement(repository, input.placementId);
    yield* requireAdviserPlacement(repository, placement, input.actor);
    yield* requireOpenPlacement(placement);

    const startsOn = input.startsOn.trim();
    const endsOn = nullableText(input.endsOn);
    const reason = input.reason.trim();
    const idempotencyKey = yield* normalizeIdempotencyKey(input.idempotencyKey);

    if (!validDateOrder(startsOn, endsOn)) {
      return yield* ojtRecordsValidationError("hold_dates_invalid");
    }

    if (reason.length < 5) {
      return yield* ojtRecordsValidationError("hold_reason_too_short");
    }

    return yield* inOjtRecordsTransaction(
      "create_hold",
      Effect.gen(function* createHoldEffect() {
        const outcome = yield* repository.createHold({
          createdById: input.actor.userId,
          endsOn,
          idempotencyKey,
          placementId: placement.placementId,
          reason,
          source: input.source,
          startsOn,
        });

        const { created, row: hold } = outcome;

        if (created) {
          yield* recordOjtAudits(
            [
              {
                action: "placement.hold_create",
                actorId: input.actor.userId,
                actorRole: input.actor.role,
                metadata: {
                  endsOn,
                  holdId: hold.slug,
                  placementId: placement.slug,
                  source: input.source,
                  startsOn,
                },
                outcome: "done",
                reason,
                targetId: placement.slug,
                targetType: "placement",
              },
            ],
            "create_hold"
          );

          yield* queueOjtStudentNotices(
            [
              {
                recipient: {
                  email: placement.studentEmail,
                  userId: placement.studentId,
                },
                relatedId: placement.slug,
                relatedType: "placement",
                template: "student_placement_hold",
                variables: {
                  endsOn: endsOn ?? "until released",
                  reason,
                  startsOn,
                },
              },
            ],
            "create_hold"
          );
        }

        return hold;
      })
    );
  }
);

export const releasePlacementHold = Effect.fn(
  "ojt-records.releasePlacementHold"
)(function* releasePlacementHold(input: {
  actor: Actor;
  holdId: string;
  placementId: string;
  reason: string;
}) {
  yield* authorize({
    action: "update",
    actor: input.actor,
    resource: "placement_hold",
    targetId: input.placementId,
    targetType: "placement",
  });
  const repository = yield* WorkRecordsRepository;
  const placement = yield* loadWorkPlacement(repository, input.placementId);
  yield* requireAdviserPlacement(repository, placement, input.actor);
  yield* requireOpenPlacement(placement);

  const reason = input.reason.trim();

  if (reason.length < 5) {
    return yield* ojtRecordsValidationError("hold_reason_too_short");
  }

  return yield* inOjtRecordsTransaction(
    "release_hold",
    Effect.gen(function* releaseHoldEffect() {
      const hold = yield* repository.releaseHold({
        holdSlug: input.holdId,
        placementId: placement.placementId,
        reason,
        releasedById: input.actor.userId,
      });

      yield* recordOjtAudits(
        [
          {
            action: "placement.hold_release",
            actorId: input.actor.userId,
            actorRole: input.actor.role,
            metadata: { holdId: hold.slug, placementId: placement.slug },
            outcome: "done",
            reason,
            targetId: placement.slug,
            targetType: "placement",
          },
        ],
        "release_hold"
      );

      yield* queueOjtStudentNotices(
        [
          {
            recipient: {
              email: placement.studentEmail,
              userId: placement.studentId,
            },
            relatedId: placement.slug,
            relatedType: "placement",
            template: "student_placement_hold_released",
            variables: {
              endsOn: hold.endsOn ?? "further notice",
              reason: reason.endsWith(".") ? reason : `${reason}.`,
              startsOn: hold.startsOn,
            },
          },
        ],
        "release_hold"
      );

      return hold;
    })
  );
});

export const listPlacementHolds = Effect.fn("ojt-records.listPlacementHolds")(
  function* listPlacementHolds(input: { actor: Actor; placementId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "placement_hold",
      targetId: input.placementId,
      targetType: "placement",
    });
    const repository = yield* WorkRecordsRepository;
    const placement = yield* loadWorkPlacement(repository, input.placementId);

    if (input.actor.role === "student") {
      yield* requireStudentPlacement(placement, input.actor);
    } else if (input.actor.role === "adviser") {
      yield* requireAdviserPlacement(repository, placement, input.actor);
    } else {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    return (yield* repository.listHolds(
      placement.placementId
    )) satisfies PlacementHoldRow[];
  }
);

export const submitOvertimeAuthorization = Effect.fn(
  "ojt-records.submitOvertimeAuthorization"
)(function* submitOvertimeAuthorization(input: {
  actor: Actor;
  conditions?: string | null;
  coveredFrom: string;
  coveredUntil?: string | null;
  documentId: string;
  idempotencyKey?: string | null;
  maxMinutes?: number | null;
  placementId: string;
}) {
  yield* authorize({
    action: "create",
    actor: input.actor,
    resource: "overtime_authorization",
    targetId: input.placementId,
    targetType: "placement",
  });
  const repository = yield* WorkRecordsRepository;
  const placement = yield* loadWorkPlacement(repository, input.placementId);
  yield* requireStudentPlacement(placement, input.actor);
  yield* requireOpenPlacement(placement);

  const coveredFrom = input.coveredFrom.trim();
  const coveredUntil = nullableText(input.coveredUntil);
  const documentId = input.documentId.trim();
  const maxMinutes = input.maxMinutes ?? null;
  const idempotencyKey = yield* normalizeIdempotencyKey(input.idempotencyKey);

  if (!validDateOrder(coveredFrom, coveredUntil)) {
    return yield* ojtRecordsValidationError("overtime_dates_invalid");
  }

  if (documentId.length === 0) {
    return yield* ojtRecordsValidationError("overtime_document_required");
  }

  if (
    maxMinutes !== null &&
    (!Number.isInteger(maxMinutes) || maxMinutes <= 0)
  ) {
    return yield* ojtRecordsValidationError("overtime_limit_invalid");
  }

  return yield* inOjtRecordsTransaction(
    "submit_overtime",
    Effect.gen(function* submitOvertimeEffect() {
      const outcome = yield* repository.createOvertimeAuthorization({
        conditions: nullableText(input.conditions),
        coveredFrom,
        coveredUntil,
        documentId,
        idempotencyKey,
        maxMinutes,
        placementId: placement.placementId,
        studentId: placement.studentId,
      });

      const { created, row } = outcome;

      if (created) {
        yield* recordOjtAudits(
          [
            {
              action: "overtime.submit",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: {
                authorizationId: row.slug,
                coveredFrom,
                coveredUntil,
                maxMinutes,
                placementId: placement.slug,
              },
              outcome: "done",
              targetId: row.slug,
              targetType: "overtime_authorization",
            },
          ],
          "submit_overtime"
        );
      }

      return row;
    })
  );
});

export const decideOvertimeAuthorization = Effect.fn(
  "ojt-records.decideOvertimeAuthorization"
)(function* decideOvertimeAuthorization(input: {
  actor: Actor;
  authorizationId: string;
  decision: typeof overtimeDecisionSchema.Type;
  placementId: string;
  reason?: string | null;
}) {
  yield* authorize({
    action: "decide",
    actor: input.actor,
    resource: "overtime_authorization",
    targetId: input.placementId,
    targetType: "placement",
  });
  const repository = yield* WorkRecordsRepository;
  const placement = yield* loadWorkPlacement(repository, input.placementId);
  yield* requireAdviserPlacement(repository, placement, input.actor);
  yield* requireOpenPlacement(placement);

  const decision = yield* Schema.decodeEffect(overtimeDecisionSchema)(
    input.decision
  ).pipe(
    Effect.mapError(() =>
      ojtRecordsValidationError("reason_too_short", { field: "decision" })
    )
  );

  const reason = nullableText(input.reason);

  if (decision === "deny" && reason === null) {
    return yield* ojtRecordsValidationError("overtime_reason_too_short");
  }

  return yield* inOjtRecordsTransaction(
    "decide_overtime",
    Effect.gen(function* decideOvertimeEffect() {
      const row = yield* repository.decideOvertimeAuthorization({
        decidedById: input.actor.userId,
        decision,
        placementId: placement.placementId,
        reason,
        slug: input.authorizationId,
      });

      yield* recordOjtAudits(
        [
          {
            action:
              decision === "approve" ? "overtime.approve" : "overtime.deny",
            actorId: input.actor.userId,
            actorRole: input.actor.role,
            metadata: {
              authorizationId: row.slug,
              coveredFrom: row.coveredFrom,
              coveredUntil: row.coveredUntil,
              decision,
              maxMinutes: row.maxMinutes,
              placementId: placement.slug,
            },
            outcome: "done",
            reason,
            targetId: row.slug,
            targetType: "overtime_authorization",
          },
        ],
        "decide_overtime"
      );

      yield* queueOjtStudentNotices(
        [
          {
            recipient: {
              email: placement.studentEmail,
              userId: placement.studentId,
            },
            relatedId: placement.slug,
            relatedType: "placement",
            template: "student_overtime_decision",
            variables: {
              coveredFrom: row.coveredFrom,
              coveredUntil: row.coveredUntil ?? "placement coverage",
              decision: decision === "approve" ? "approved" : "denied",
              reason: reason ?? "No reason recorded.",
            },
          },
        ],
        "decide_overtime"
      );

      if (decision === "approve") {
        yield* reconcilePlacementCreditRelease({
          actor: input.actor,
          placementId: placement.slug,
        });
      }

      return row;
    })
  );
});

export const listOvertimeAuthorizations = Effect.fn(
  "ojt-records.listOvertimeAuthorizations"
)(function* listOvertimeAuthorizations(input: {
  actor: Actor;
  placementId: string;
}) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "overtime_authorization",
    targetId: input.placementId,
    targetType: "placement",
  });
  const repository = yield* WorkRecordsRepository;
  const placement = yield* loadWorkPlacement(repository, input.placementId);

  if (input.actor.role === "student") {
    yield* requireStudentPlacement(placement, input.actor);
  } else if (input.actor.role === "adviser") {
    yield* requireAdviserPlacement(repository, placement, input.actor);
  } else {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  return (yield* repository.listOvertimeAuthorizations(
    placement.placementId
  )) satisfies OvertimeAuthorizationRow[];
});

const loadSummaryPlacement = Effect.fn("ojt-records.loadSummaryPlacement")(
  function* loadSummaryPlacement(input: { actor: Actor; placementId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "work_summary",
      targetId: input.placementId,
      targetType: "placement",
    });
    const repository = yield* WorkRecordsRepository;
    const placement = yield* loadWorkPlacement(repository, input.placementId);

    if (input.actor.role === "student") {
      yield* requireStudentPlacement(placement, input.actor);
    } else if (input.actor.role === "adviser") {
      yield* requireAdviserPlacement(repository, placement, input.actor);
    } else if (input.actor.role === "company_representative") {
      if (placement.source !== "internal") {
        return yield* ojtRecordsNotFoundError("placement");
      }

      return yield* ojtRecordsForbiddenError("action_not_allowed");
    } else {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    return { repository, placement };
  }
);

const summaryPlacement = (placement: WorkPlacementContext) => ({
  companyName: placement.companyName,
  officialStartDate: placement.officialStartDate,
  positionTitle: placement.positionTitle,
  programCode: placement.programCode,
  programName: placement.programName,
  slug: placement.slug,
  status: placement.status,
  studentName: placement.studentName,
});

export type WorkPlacementSummary = ReturnType<typeof summaryPlacement>;

const certificateStatus = (
  placement: WorkPlacementContext,
  credit: WorkCreditSummaryView,
  certifiedHours: number | null
) => ({
  canReceive:
    !placementIsClosed(placement.status) &&
    credit.targetMinutes !== null &&
    credit.officialMinutes >= credit.targetMinutes,
  certifiedHours,
  requiredHours: placement.requiredHoursSnapshot,
  satisfied:
    certifiedHours !== null &&
    credit.targetMinutes !== null &&
    certifiedHours * 60 >= credit.targetMinutes,
});

export const recordCertificateReceipt = Effect.fn(
  "ojt-records.recordCertificateReceipt"
)(function* recordCertificateReceipt(input: {
  actor: Actor;
  placementId: string;
  certifiedHours: number;
  physicalReceipt: boolean;
}) {
  yield* authorize({
    action: "decide",
    actor: input.actor,
    resource: "clearance_folder",
    targetId: input.placementId,
    targetType: "placement",
  });

  if (
    !input.physicalReceipt ||
    !Number.isInteger(input.certifiedHours) ||
    input.certifiedHours <= 0 ||
    input.certifiedHours > 2_147_483_647
  ) {
    return yield* ojtRecordsValidationError("certificate_invalid");
  }

  return yield* inOjtRecordsTransaction(
    "record_certificate",
    Effect.gen(function* receiveCertificate() {
      const repository = yield* WorkRecordsRepository;
      const placement = yield* loadWorkPlacement(repository, input.placementId);
      yield* requireAdviserPlacement(repository, placement, input.actor);
      yield* requireOpenPlacement(placement);

      const credit = creditSummaryOf(
        placement,
        yield* repository.readCreditFacts(placement)
      );

      const certificate = certificateStatus(
        placement,
        credit,
        input.certifiedHours
      );

      if (!certificate.canReceive) {
        return yield* ojtRecordsConflictError("gated_progress", {
          gate:
            credit.targetMinutes === null
              ? "hours_target_missing"
              : "hours_short",
          recordedMinutes: credit.officialMinutes,
        });
      }

      const previousHours = yield* repository.latestCertificateHours(
        placement.placementId
      );

      if (previousHours !== input.certifiedHours) {
        yield* repository.recordCertificate({
          placementId: placement.placementId,
          adviserId: input.actor.userId,
          certifiedHours: input.certifiedHours,
        });
        yield* recordOjtAudits(
          [
            {
              action: "placement.certificate_received",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: {
                certifiedHours: input.certifiedHours,
                previousHours,
                satisfied: certificate.satisfied,
              },
              outcome: "done",
              targetId: placement.slug,
              targetType: "placement",
            },
          ],
          "record_certificate"
        );
      }

      return { ...certificate, previousHours };
    })
  );
});

export const readPlacementWorkSummary = Effect.fn(
  "ojt-records.readPlacementWorkSummary"
)(function* readPlacementWorkSummary(input: {
  actor: Actor;
  placementId: string;
}) {
  const { repository, placement } = yield* loadSummaryPlacement(input);

  const today = manilaDateOnly(yield* DateTime.nowAsDate);

  const [facts, holds, certifiedHours] = yield* Effect.all([
    repository.readCreditFacts(placement),
    repository.listHolds(placement.placementId, today),
    repository.latestCertificateHours(placement.placementId),
  ]);

  const credit = creditSummaryOf(placement, facts);

  const blocked = recordingBlockedReason({
    coverages: facts.coverages,
    date: today,
    holds,
    officialStartDate: placement.officialStartDate,
    placementStatus: placement.status,
    scope: {
      programId: placement.programId,
      workplace: workplaceScopeOf(placement),
    },
  });

  return {
    blockedReason: blocked === null ? null : recordingBlockedMessage(blocked),
    canRecord: blocked === null,
    certificate: certificateStatus(placement, credit, certifiedHours),
    credit,
    placement: summaryPlacement(placement),
  };
});

export const readAdviserWorkSummaries = Effect.fn(
  "ojt-records.readAdviserWorkSummaries"
)(function* readAdviserWorkSummaries(input: WorkPage & { actor: Actor }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "work_summary",
    targetType: "work_summary",
  });

  if (input.actor.role !== "adviser") {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  const repository = yield* WorkRecordsRepository;

  const placements = yield* repository.listForAdviser(
    input.actor.userId,
    workPage(input)
  );

  const factsList = yield* repository.readCreditFactsForPlacements(placements);

  const today = manilaDateOnly(yield* DateTime.nowAsDate);

  const states = yield* repository.completionFacts(
    placements.map((row) => row.slug),
    today
  );

  const bySlug = new Map(states.map((row) => [row.slug, row]));

  const clearances = yield* readInitialRequirementsClearance(
    placements.map((row) => ({ ...row, includeFinal: true }))
  ).pipe(
    Effect.mapError((cause) =>
      ojtRecordsDatabaseError("read_work_records", cause)
    )
  );

  return yield* effectForEach(placements, (placement, index) => {
    const facts = factsList[index];

    if (facts === undefined) {
      return Effect.fail(ojtRecordsDatabaseError("read_work_records"));
    }

    const credit = creditSummaryOf(placement, facts);

    const summary = {
      ...summaryPlacement(placement),
      requirementsComplete: clearances[index] === true,
    };

    if (credit.remainingMinutes !== 0 || placementIsClosed(placement.status)) {
      return Effect.succeed({ credit, placement: summary });
    }

    const state = bySlug.get(placement.slug);

    const ready =
      state !== undefined &&
      completionBlockers(
        placement.status,
        placement.requiredHoursSnapshot,
        credit.remainingMinutes,
        clearances[index],
        state
      ).length === 0;

    return Effect.succeed({
      credit,
      placement: ready
        ? { ...summary, status: "pending_completion_review" as const }
        : summary,
    });
  });
});

export const readRepresentativeInternSummaries = Effect.fn(
  "ojt-records.readRepresentativeInternSummaries"
)(function* readRepresentativeInternSummaries(
  input: WorkPage & { actor: Actor }
) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "work_summary",
    targetType: "work_summary",
  });

  if (input.actor.role !== "company_representative") {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  const repository = yield* WorkRecordsRepository;

  const placements = yield* repository.listForRepresentative(
    input.actor.userId,
    workPage(input)
  );

  const internalPlacements = placements.filter(
    (placement) => placement.source === "internal"
  );

  const factsList =
    yield* repository.readCreditFactsForPlacements(internalPlacements);

  return yield* effectForEach(internalPlacements, (placement, index) => {
    const facts = factsList[index];

    if (facts === undefined) {
      return Effect.fail(ojtRecordsDatabaseError("read_work_records"));
    }

    const credit = creditSummaryOf(placement, facts);

    return Effect.succeed({
      adviserName: placement.adviserName,
      branchName: placement.branchName,
      credit: {
        officialMinutes: credit.officialMinutes,
        remainingMinutes: credit.remainingMinutes,
        targetMinutes: credit.targetMinutes,
      },
      officialStartDate: placement.officialStartDate,
      positionTitle: placement.positionTitle,
      programName: placement.programName,
      semesterEndDate: placement.semesterEndDate,
      slug: placement.slug,
      status: placement.status,
      studentName: placement.studentName,
    });
  });
});

const emptyStoredLedger: StoredPlacementLedger = {
  departmentPeriods: [],
  privateDetails: null,
};

const departmentPeriodLineOf = (period: LedgerDepartmentPeriod) => {
  const note = period.notes ?? "";

  return `- ${period.department}: ${period.startedOn} to ${period.endedOn ?? "present"}${note.length > 0 ? ` (${note})` : ""}`;
};

export const ledgerTextOf = (
  placement: LedgerPlacementFacts,
  ledger: StoredPlacementLedger = emptyStoredLedger
) => {
  const periodLines = ledger.departmentPeriods.map(departmentPeriodLineOf);

  const lines = [
    "Catalyst Apprentice Ledger",
    `Student: ${placement.studentName}`,
    `Student ID: ${placement.studentNumber ?? "Not recorded"}`,
    `Program: ${placement.programName} (${placement.programCode})`,
    `Section: ${placement.sectionName ?? "Not recorded"}`,
    `Company: ${placement.companyName}`,
    `Position: ${placement.positionTitle}`,
    `Supervisor: ${placement.supervisorName ?? "Not recorded"}`,
    `Adviser: ${placement.adviserName ?? "Not recorded"}`,
    `Official start: ${placement.officialStartDate ?? "Not recorded"}`,
    `Semester end reference: ${placement.semesterEndDate ?? "Not recorded"}`,
    `Schedule: ${placement.schedule ?? "Not recorded"}`,
    periodLines.length === 0
      ? "Department periods: none recorded."
      : "Department periods:",
    ...periodLines,
    ...(ledger.privateDetails === null
      ? []
      : ["Additional details:", ledger.privateDetails]),
    "Credit effect: this Ledger does not add official credited time.",
  ];

  return lines.join("\n");
};

export const readStudentLedger = Effect.fn("ojt-records.readStudentLedger")(
  function* readStudentLedger(input: { actor: Actor; placementId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "work_summary",
      targetId: input.placementId,
      targetType: "placement",
    });
    const repository = yield* WorkRecordsRepository;
    const placement = yield* loadWorkPlacement(repository, input.placementId);

    if (input.actor.role === "student") {
      yield* requireStudentPlacement(placement, input.actor);
    } else if (input.actor.role === "adviser") {
      yield* requireAdviserPlacement(repository, placement, input.actor);
    } else {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    const facts = yield* repository.readLedgerFacts(placement);
    const stored = yield* repository.readLedgerState(placement);

    return {
      creditEffectMinutes: 0,
      departmentPeriods: stored.departmentPeriods,
      facts,
      privateDetails: stored.privateDetails,
      text: ledgerTextOf(facts, stored),
    };
  }
);

export const saveStudentLedger = Effect.fn("ojt-records.saveStudentLedger")(
  function* saveStudentLedger(input: {
    actor: Actor;
    departmentPeriods?: readonly LedgerDepartmentPeriod[] | null;
    placementId: string;
    privateDetails?: string | null;
  }) {
    yield* authorize({
      action: input.actor.role === "student" ? "read" : "update",
      actor: input.actor,
      resource: "work_summary",
      targetId: input.placementId,
      targetType: "placement",
    });
    const repository = yield* WorkRecordsRepository;
    const placement = yield* loadWorkPlacement(repository, input.placementId);

    if (input.actor.role === "student") {
      yield* requireStudentPlacement(placement, input.actor);
    } else if (input.actor.role === "adviser") {
      yield* requireAdviserPlacement(repository, placement, input.actor);
    } else {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    yield* requireOpenPlacement(placement);

    const decoded = yield* Schema.decodeEffect(ledgerInputSchema)({
      departmentPeriods: (input.departmentPeriods ?? []).map((period) => ({
        department: period.department,
        endedOn: period.endedOn,
        notes: period.notes ?? null,
        startedOn: period.startedOn,
      })),
      privateDetails: nullableText(input.privateDetails),
    }).pipe(
      Effect.mapError(() =>
        ojtRecordsValidationError("journal_entry_date_invalid", {
          field: "departmentPeriods",
        })
      )
    );

    for (const period of decoded.departmentPeriods) {
      if (period.endedOn !== null && period.endedOn < period.startedOn) {
        return yield* ojtRecordsValidationError("hold_dates_invalid", {
          field: "departmentPeriods",
        });
      }
    }

    const facts = yield* repository.readLedgerFacts(placement);

    const saved = yield* inOjtRecordsTransaction(
      "save_draft",
      repository.saveLedger({
        placementId: placement.placementId,
        departmentPeriods: decoded.departmentPeriods,
        privateDetails: decoded.privateDetails,
        updatedById: input.actor.userId,
      })
    );

    return {
      creditEffectMinutes: 0,
      departmentPeriods: saved.departmentPeriods,
      facts,
      privateDetails: saved.privateDetails,
      text: ledgerTextOf(facts, saved),
    };
  }
);

export const savePlacementLedger = saveStudentLedger;

export const readWorkCreditSummary = Effect.fn(
  "ojt-records.readWorkCreditSummary"
)(function* readWorkCreditSummary(input: {
  actor: Actor;
  placementId: string;
}) {
  const { repository, placement } = yield* loadSummaryPlacement(input);

  return creditSummaryOf(
    placement,
    yield* repository.readCreditFacts(placement)
  );
});

const recordCreditMilestones = Effect.fn("ojt-records.recordCreditMilestones")(
  function* recordCreditMilestones(
    placement: WorkPlacementContext,
    officialMinutes: number,
    now: Date
  ) {
    const repository = yield* WorkRecordsRepository;

    const milestones = [
      {
        field: "pefUnlockedAt",
        hours: placement.pefThresholdHoursSnapshot,
        instructions: "Prepare for the student’s paper evaluation.",
      },
      {
        field: "creditTargetReachedAt",
        hours: placement.requiredHoursSnapshot,
        instructions: "Prepare the physical Certificate of Completion.",
      },
    ] as const;

    for (const milestone of milestones) {
      if (
        milestone.hours === null ||
        milestone.hours <= 0 ||
        officialMinutes < milestone.hours * 60
      ) {
        continue;
      }

      const first = yield* repository.releaseCreditOnce({
        now,
        placementId: placement.placementId,
        milestone: milestone.field,
      });

      if (!first) {
        continue;
      }

      const related = { relatedId: placement.slug, relatedType: "placement" };

      if (milestone.field === "pefUnlockedAt") {
        yield* queueOjtStudentNotices(
          [
            {
              ...related,
              dedupeKey: `pef-unlocked:${placement.slug}`,
              recipient: {
                userId: placement.studentId,
                email: placement.studentEmail,
              },
              template: "student_pef_unlocked",
              variables: {},
            },
          ],
          "release_credit"
        );
      }

      const recipient = yield* repository.milestoneRepresentative(
        placement.placementId
      );

      if (recipient) {
        yield* queueRepresentativeNotice({
          ...related,
          recipient,
          dedupeKey: `credit-milestone:${milestone.field}:${placement.slug}`,
          template: "representative_credit_milestone",
          variables: {
            student: placement.studentName,
            hours: String(milestone.hours),
            instructions: milestone.instructions,
          },
        }).pipe(
          Effect.mapError((cause) =>
            ojtRecordsDatabaseError("release_credit", cause)
          )
        );
      }
    }
  }
);

export const reconcilePlacementCreditRelease = Effect.fn(
  "ojt-records.reconcilePlacementCreditRelease"
)(function* reconcilePlacementCreditRelease(input: {
  actor: Actor;
  placementId: string;
}) {
  yield* authorize({
    action: "update",
    actor: input.actor,
    resource: "work_summary",
    targetId: input.placementId,
    targetType: "placement",
  });
  const repository = yield* WorkRecordsRepository;
  const placement = yield* loadWorkPlacement(repository, input.placementId);
  yield* requireAdviserPlacement(repository, placement, input.actor);

  const facts = yield* repository.readCreditFacts(placement);

  if (!facts.initialRequirementsCleared || !facts.moaCoverageConfirmed) {
    return { officialMinutes: 0, released: false };
  }

  const credit = computePlacementCredit(creditFactsInput(facts));

  if (credit.officialMinutes <= 0) {
    return { officialMinutes: credit.officialMinutes, released: false };
  }

  const now = yield* DateTime.nowAsDate;

  return yield* inOjtRecordsTransaction(
    "release_credit",
    Effect.gen(function* releaseCreditEffect() {
      yield* recordCreditMilestones(placement, credit.officialMinutes, now);

      const released = yield* repository.releaseCreditOnce({
        milestone: "creditReleasedAt",
        now,
        placementId: placement.placementId,
      });

      if (!released) {
        return { officialMinutes: credit.officialMinutes, released: false };
      }

      yield* recordOjtAudits(
        [
          {
            action: "placement.credit_release",
            actorId: input.actor.userId,
            actorRole: input.actor.role,
            metadata: {
              officialMinutes: credit.officialMinutes,
              placementId: placement.slug,
              verifiedMinutes: credit.verifiedMinutes,
            },
            outcome: "done",
            targetId: placement.slug,
            targetType: "placement",
          },
        ],
        "release_credit"
      );

      yield* queueOjtStudentNotices(
        [
          {
            recipient: {
              email: placement.studentEmail,
              userId: placement.studentId,
            },
            relatedId: placement.slug,
            relatedType: "placement",
            template: "student_credit_released",
            variables: {
              officialMinutes: String(credit.officialMinutes),
            },
          },
        ],
        "release_credit"
      );

      return { officialMinutes: credit.officialMinutes, released: true };
    })
  );
});

const completionBlockers = (
  status: string,
  target: number,
  remainingMinutes: number | null,
  requirements: boolean | undefined,
  state: {
    hours: number | null;
    wars: boolean;
    unresolved: boolean;
    ledger: boolean;
    score: number | null;
    approved: boolean;
    recorded: Date | null;
  }
) => {
  const { hours } = state;
  const blockers: string[] = [];

  if (!["active", "pending_completion_review"].includes(status)) {
    blockers.push("Placement must be active.");
  }

  if (remainingMinutes !== 0) {
    blockers.push("Reach the official hours target.");
  }

  if (requirements !== true) {
    blockers.push("Clear all required documents and physical receipts.");
  }

  if (!state.wars) {
    blockers.push(
      "Resolve outstanding time entries and approve all applicable weekly reports."
    );
  }

  if (state.unresolved) {
    blockers.push("Resolve holds, overtime and placement changes.");
  }

  if (!state.ledger) {
    blockers.push("Approve the Apprentice Ledger.");
  }

  if (state.score === null) {
    blockers.push("Record the evaluation score.");
  }

  if (hours === null || hours < target) {
    blockers.push("Receive a certificate covering the required hours.");
  }

  if (!state.approved || state.recorded === null) {
    blockers.push("Receive and approve the final softbound Narrative.");
  }

  return blockers;
};

interface CompletionScope {
  actor: Actor;
  placementId: string;
}

export const readCompletion = Effect.fn("ojt-records.readCompletion")(
  function* readCompletion(input: CompletionScope) {
    const { placement, repository } = yield* loadSummaryPlacement(input);
    const today = manilaDateOnly(yield* DateTime.nowAsDate);
    const [state] = yield* repository.completionFacts([placement.slug], today);

    if (!state) {
      return yield* ojtRecordsDatabaseError("read_work_records");
    }

    const credit = creditSummaryOf(
      placement,
      yield* repository.readCreditFacts(placement)
    );

    const [requirements] = yield* readInitialRequirementsClearance([
      { ...placement, includeFinal: true },
    ]).pipe(
      Effect.mapError((cause) =>
        ojtRecordsDatabaseError("read_work_records", cause)
      )
    );

    const date =
      state.recorded === null ? null : manilaDateOnly(state.recorded);

    const blockers = completionBlockers(
      placement.status,
      placement.requiredHoursSnapshot,
      credit.remainingMinutes,
      requirements,
      state
    );

    return {
      student: placement.studentName,
      ledger: state.ledger,
      completed: state.completed?.toISOString() ?? null,
      date,
      blockers,
      ready: blockers.length === 0,
      credit,
    };
  }
);

export const reviewCompletion = Effect.fn("ojt-records.reviewCompletion")(
  function* reviewCompletion(
    input: CompletionScope & { decision: "ledger" | "complete" }
  ) {
    yield* authorize({
      actor: input.actor,
      action: "decide",
      resource: "completion",
      targetType: "placement",
      targetId: input.placementId,
    });

    return yield* inOjtRecordsTransaction(
      "confirm_completion",
      Effect.gen(function* confirmPlacementTransaction() {
        const repository = yield* WorkRecordsRepository;
        yield* repository.lockCompletion(
          input.placementId.trim(),
          input.actor.userId
        );

        const placement = yield* loadWorkPlacement(
          repository,
          input.placementId
        );

        yield* requireAdviserPlacement(repository, placement, input.actor);

        const review = yield* readCompletion(input);
        const complete = input.decision === "complete";

        if (complete && review.completed !== null) {
          return review;
        }

        if (complete && (!review.ready || review.date === null)) {
          return yield* ojtRecordsConflictError("gated_progress");
        }

        const now = yield* DateTime.nowAsDate;

        const saved = yield* repository.finalize(
          placement.slug,
          input.actor.userId,
          now,
          complete ? review.date : null
        );

        if (!saved) {
          return yield* ojtRecordsConflictError("recording_blocked");
        }

        yield* recordOjtAudits(
          [
            {
              action: complete
                ? "placement.completed"
                : "placement.ledger_approved",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              outcome: "done",
              targetType: "placement",
              targetId: placement.slug,
              metadata: {
                officialMinutes: review.credit.officialMinutes,
                officialDate: review.date,
              },
            },
          ],
          "confirm_completion"
        );

        if (complete) {
          yield* queueOjtStudentNotices(
            [
              {
                recipient: {
                  email: placement.studentEmail,
                  userId: placement.studentId,
                },
                relatedId: placement.slug,
                relatedType: "placement",
                template: "student_ojt_completed",
                dedupeKey: `completed:${placement.slug}`,
                variables: {},
              },
            ],
            "confirm_completion"
          );
        }

        return yield* readCompletion(input);
      })
    );
  }
);
