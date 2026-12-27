import { manilaDateOnly } from "@core/modules/ojt-records/domain/time-calendar";
import {
  computePlacementCredit,
  recordingBlockedMessage,
  recordingBlockedReason,
} from "@core/modules/ojt-records/domain/work-eligibility";
import type { PlacementCreditSummary } from "@core/modules/ojt-records/domain/work-eligibility";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { recordOjtAudits, queueOjtStudentNotices } from "./ojt-event-recording";
import { authorizeOjtRecords as authorize } from "./ojt-records-authorize";
import {
  ojtRecordsConflictError,
  ojtRecordsForbiddenError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "./ojt-records-errors";
import { WorkRecordsRepository } from "./ports/work-records-repository";
import type {
  LedgerPlacementFacts,
  MoaCoverageRow,
  OvertimeAuthorizationRow,
  PlacementCreditFactRow,
  PlacementHoldRow,
  SharedMoaCoverageRow,
  WorkPlacementContext,
} from "./ports/work-records-repository";
import { inOjtRecordsTransaction } from "./transaction";
import {
  loadWorkPlacement,
  requireAdviserPlacement,
  requireStudentPlacement,
} from "./work-records-auth";

const trimmed = (value: string | null | undefined) => (value ?? "").trim();

const nullableReason = (value: string | null | undefined) => {
  const text = trimmed(value);

  return text.length > 0 ? text : null;
};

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

const summaryOf = (
  placement: WorkPlacementContext,
  credit: PlacementCreditSummary
) => {
  const target = credit.remainingMinutes;

  return {
    actualMinutes: credit.actualRenderedMinutes,
    approvedOvertimeMinutes: credit.approvedOvertimeMinutes,
    approvedMinutes: credit.approvedRenderedMinutes,
    authorizedOvertimeMinutes: credit.authorizedOvertimeMinutes,
    carryOverMinutes: placement.carryOverMinutes,
    creditCeilingMinutes:
      placement.creditCeilingHoursSnapshot === null
        ? null
        : placement.creditCeilingHoursSnapshot * 60,
    creditWithheldMinutes: credit.creditWithheldMinutes,
    deniedOvertimeMinutes: credit.deniedOvertimeMinutes,
    excessMinutes: credit.excessOverTargetMinutes,
    officialMinutes: credit.officialMinutes,
    pefThresholdMinutes:
      placement.pefThresholdHoursSnapshot === null
        ? null
        : placement.pefThresholdHoursSnapshot * 60,
    pefUnlocked: credit.pefUnlocked,
    pendingOvertimeMinutes: credit.pendingOvertimeMinutes,
    progressPercent: credit.progressPercent,
    regularMinutes: credit.regularApprovedMinutes,
    remainingMinutes: target,
    targetMinutes:
      placement.requiredHoursSnapshot > 0
        ? placement.requiredHoursSnapshot * 60
        : null,
    verifiedMinutes: credit.verifiedMinutes,
  };
};

const creditFactsInput = (
  placement: WorkPlacementContext,
  facts: PlacementCreditFactRow
) => {
  const input = {
    carryOverMinutes: facts.carryOverMinutes,
    creditCeilingMinutes: facts.creditCeilingMinutes,
    initialRequirementsCleared: facts.initialRequirementsCleared,
    overtimeAuthorizations: facts.overtimeAuthorizations,
    pefThresholdMinutes: facts.pefThresholdMinutes,
    targetMinutes: facts.targetMinutes,
    timeRecords: facts.timeRecords,
  };

  return placement.pefThresholdHoursSnapshot === null
    ? { ...input, approvedTotalMinutes: facts.approvedMinutesTotal }
    : input;
};

const creditFor = (
  repository: WorkRecordsRepository["Service"],
  placement: WorkPlacementContext
) =>
  Effect.gen(function* creditForEffect() {
    const facts = yield* repository.readCreditFacts(placement);

    return summaryOf(
      placement,
      computePlacementCredit(creditFactsInput(placement, facts))
    );
  });

export type WorkCreditSummaryView = ReturnType<typeof summaryOf>;

export const confirmMoaCoverage = Effect.fn("ojt-records.confirmMoaCoverage")(
  function* confirmMoaCoverage(input: {
    actor: Actor;
    agreementReference?: string | null;
    coveredFrom: string;
    coveredProgramId?: string | null;
    coveredUntil?: string | null;
    coveredWorkplace?: string | null;
    documentId?: string | null;
    notes?: string | null;
    placementId: string;
    notarized?: boolean;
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
    yield* requireAdviserPlacement(placement, input.actor);

    const coveredFrom = input.coveredFrom.trim();
    const coveredUntil = nullableText(input.coveredUntil);
    const agreementReference = nullableText(input.agreementReference);
    const documentId = nullableText(input.documentId);
    const notes = nullableText(input.notes);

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

    if (agreementReference === null && documentId === null) {
      return yield* ojtRecordsValidationError(
        "moa_reference_or_document_required"
      );
    }

    if (
      placement.officialStartDate !== null &&
      placement.officialStartDate < coveredFrom
    ) {
      return yield* ojtRecordsConflictError("moa_coverage_invalid", {
        status: "coverage_before_start",
      });
    }

    if (
      placement.officialStartDate !== null &&
      coveredUntil !== null &&
      placement.officialStartDate > coveredUntil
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
          coveredFrom,
          coveredProgramId: nullableText(input.coveredProgramId),
          coveredUntil,
          coveredWorkplace: nullableText(input.coveredWorkplace),
          documentId,
          notes,
          notarized: true,
          placementId: placement.placementId,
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

        return row;
      })
    );

    return saved;
  }
);

export const listMoaCoverages = Effect.fn("ojt-records.listMoaCoverages")(
  function* listMoaCoverages(input: { actor: Actor; placementId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "moa",
      targetId: input.placementId,
      targetType: "placement",
    });
    const repository = yield* WorkRecordsRepository;
    const placement = yield* loadWorkPlacement(repository, input.placementId);

    if (input.actor.role === "student") {
      yield* requireStudentPlacement(placement, input.actor);
    } else if (input.actor.role === "adviser") {
      yield* requireAdviserPlacement(placement, input.actor);
    } else if (input.actor.role !== "auditor") {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    return (yield* repository.listMoaCoverages(
      placement.placementId
    )) satisfies MoaCoverageRow[];
  }
);

export const listSharedMoaCoverages = Effect.fn(
  "ojt-records.listSharedMoaCoverages"
)(function* listSharedMoaCoverages(input: {
  actor: Actor;
  agreementReference?: string | null;
}) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "moa",
    targetType: "moa",
  });

  if (
    input.actor.role !== "adviser" &&
    input.actor.role !== "auditor" &&
    input.actor.role !== "admin"
  ) {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  const repository = yield* WorkRecordsRepository;

  return (yield* repository.listSharedMoaCoverages({
    agreementReference: nullableText(input.agreementReference),
  })) satisfies SharedMoaCoverageRow[];
});

export const createPlacementHold = Effect.fn("ojt-records.createPlacementHold")(
  function* createPlacementHold(input: {
    actor: Actor;
    endsOn?: string | null;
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
    yield* requireAdviserPlacement(placement, input.actor);

    const startsOn = input.startsOn.trim();
    const endsOn = nullableText(input.endsOn);
    const reason = input.reason.trim();

    if (!validDateOrder(startsOn, endsOn)) {
      return yield* ojtRecordsValidationError("hold_dates_invalid");
    }

    if (reason.length < 5) {
      return yield* ojtRecordsValidationError("hold_reason_too_short");
    }

    return yield* inOjtRecordsTransaction(
      "create_hold",
      Effect.gen(function* createHoldEffect() {
        const hold = yield* repository.createHold({
          createdById: input.actor.userId,
          endsOn,
          placementId: placement.placementId,
          reason,
          source: input.source,
          startsOn,
        });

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
  yield* requireAdviserPlacement(placement, input.actor);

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
            template: "student_placement_hold",
            variables: {
              endsOn: "released",
              reason,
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
      yield* requireAdviserPlacement(placement, input.actor);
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

  const coveredFrom = input.coveredFrom.trim();
  const coveredUntil = nullableText(input.coveredUntil);
  const documentId = input.documentId.trim();
  const maxMinutes = input.maxMinutes ?? null;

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
      const row = yield* repository.createOvertimeAuthorization({
        conditions: nullableText(input.conditions),
        coveredFrom,
        coveredUntil,
        documentId,
        maxMinutes,
        placementId: placement.placementId,
        studentId: placement.studentId,
      });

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

      return row;
    })
  );
});

export const decideOvertimeAuthorization = Effect.fn(
  "ojt-records.decideOvertimeAuthorization"
)(function* decideOvertimeAuthorization(input: {
  actor: Actor;
  authorizationId: string;
  decision: "approve" | "deny";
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
  yield* requireAdviserPlacement(placement, input.actor);

  const reason = nullableReason(input.reason);

  if (input.decision === "deny" && reason === null) {
    return yield* ojtRecordsValidationError("overtime_reason_too_short");
  }

  return yield* inOjtRecordsTransaction(
    "decide_overtime",
    Effect.gen(function* decideOvertimeEffect() {
      const row = yield* repository.decideOvertimeAuthorization({
        decidedById: input.actor.userId,
        decision: input.decision,
        reason,
        slug: input.authorizationId,
      });

      yield* recordOjtAudits(
        [
          {
            action:
              input.decision === "approve"
                ? "overtime.approve"
                : "overtime.deny",
            actorId: input.actor.userId,
            actorRole: input.actor.role,
            metadata: {
              authorizationId: row.slug,
              coveredFrom: row.coveredFrom,
              coveredUntil: row.coveredUntil,
              decision: input.decision,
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
              decision: input.decision === "approve" ? "approved" : "denied",
              reason: reason ?? "No reason recorded.",
            },
          },
        ],
        "decide_overtime"
      );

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
    yield* requireAdviserPlacement(placement, input.actor);
  } else {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  return (yield* repository.listOvertimeAuthorizations(
    placement.placementId
  )) satisfies OvertimeAuthorizationRow[];
});

export const readPlacementWorkSummary = Effect.fn(
  "ojt-records.readPlacementWorkSummary"
)(function* readPlacementWorkSummary(input: {
  actor: Actor;
  placementId: string;
}) {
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
    yield* requireAdviserPlacement(placement, input.actor);
  } else if (input.actor.role === "company_representative") {
    if (placement.source !== "internal") {
      return yield* ojtRecordsNotFoundError("placement");
    }

    if (placement.companyEmployerUserId !== input.actor.userId) {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }
  } else {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  const [credit, coverages, holds] = yield* Effect.all([
    creditFor(repository, placement),
    repository.listMoaCoverages(placement.placementId),
    repository.listHolds(placement.placementId),
  ]);

  const today = manilaDateOnly(yield* DateTime.nowAsDate);

  const blocked = recordingBlockedReason({
    coverages,
    date: today,
    holds,
    officialStartDate: placement.officialStartDate,
    placementStatus: placement.status,
  });

  return {
    blockedReason: blocked === null ? null : recordingBlockedMessage(blocked),
    canRecord: blocked === null,
    credit,
    placement,
  };
});

export const readAdviserWorkSummaries = Effect.fn(
  "ojt-records.readAdviserWorkSummaries"
)(function* readAdviserWorkSummaries(input: { actor: Actor }) {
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
  const placements = yield* repository.listForAdviser(input.actor.userId);

  return yield* Effect.forEach(
    placements,
    (placement) =>
      Effect.map(creditFor(repository, placement), (credit) => ({
        credit,
        placement,
      })),
    { concurrency: 1 }
  );
});

export const readRepresentativeInternSummaries = Effect.fn(
  "ojt-records.readRepresentativeInternSummaries"
)(function* readRepresentativeInternSummaries(input: { actor: Actor }) {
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
    input.actor.userId
  );

  return yield* Effect.forEach(
    placements.flatMap((placement) =>
      placement.source === "internal" ? [placement] : []
    ),
    (placement) =>
      Effect.map(creditFor(repository, placement), (credit) => ({
        adviserName: placement.adviserName,
        branchName: placement.branchName,
        companyName: placement.companyName,
        credit,
        officialStartDate: placement.officialStartDate,
        placementId: placement.placementId,
        positionTitle: placement.positionTitle,
        programCode: placement.programCode,
        programName: placement.programName,
        sectionName: placement.sectionName,
        semesterEndDate: placement.semesterEndDate,
        slug: placement.slug,
        status: placement.status,
        studentName: placement.studentName,
        studentNumber: placement.studentNumber,
      })),
    { concurrency: 1 }
  );
});

const ledgerTextOf = (placement: LedgerPlacementFacts) => {
  const lines = [
    "Catalyst Apprentice Ledger",
    `Student: ${placement.studentName}`,
    `Student ID: ${placement.studentNumber ?? "Not recorded"}`,
    `Program: ${placement.programName} (${placement.programCode})`,
    `Section: ${placement.sectionName ?? "Not recorded"}`,
    `Company: ${placement.companyName}`,
    `Position: ${placement.positionTitle}`,
    `Adviser: ${placement.adviserName ?? "Not recorded"}`,
    `Official start: ${placement.officialStartDate ?? "Not recorded"}`,
    `Semester end reference: ${placement.semesterEndDate ?? "Not recorded"}`,
    `Schedule: ${placement.schedule ?? "Not recorded"}`,
    "Department periods: enter dated rotations on the printed form.",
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
      yield* requireAdviserPlacement(placement, input.actor);
    } else {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    const facts = yield* repository.readLedgerFacts(placement);

    return {
      creditEffectMinutes: 0,
      departmentPeriods: [],
      facts,
      text: ledgerTextOf(facts),
    };
  }
);

export const readWorkCreditSummary = Effect.fn(
  "ojt-records.readWorkCreditSummary"
)(function* readWorkCreditSummary(input: {
  actor: Actor;
  placementId: string;
}) {
  const summary = yield* readPlacementWorkSummary(input);

  return summary.credit;
});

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
  yield* requireAdviserPlacement(placement, input.actor);

  const facts = yield* repository.readCreditFacts(placement);

  if (!facts.initialRequirementsCleared) {
    return { officialMinutes: 0, released: false };
  }

  const credit = computePlacementCredit(creditFactsInput(placement, facts));

  if (credit.officialMinutes <= 0) {
    return { officialMinutes: credit.officialMinutes, released: false };
  }

  const now = yield* DateTime.nowAsDate;

  return yield* inOjtRecordsTransaction(
    "confirm_moa_coverage",
    Effect.gen(function* releaseCreditEffect() {
      const released = yield* repository.releaseCreditOnce({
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
            template: "student_credit_released",
            variables: {
              officialMinutes: String(credit.officialMinutes),
            },
          },
        ],
        "confirm_moa_coverage"
      );

      return { officialMinutes: credit.officialMinutes, released: true };
    })
  );
});
