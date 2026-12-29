import { Schema } from "effect";

export {
  modeAllowsDigital,
  modeAllowsPhysical,
  modeRequiresDigital,
  modeRequiresPhysical,
  requirementSubmissionModeLabels,
  requirementSubmissionModeOf,
  requirementSubmissionModes,
  submissionRequirementSatisfied,
} from "@core/shared/requirement-mode";

export type { RequirementSubmissionMode } from "@core/shared/requirement-mode";

export interface MoaCoverageScope {
  readonly programId?: string | null | undefined;
  readonly workplace?: string | null | undefined;
}

export interface MoaCoverageFact {
  readonly agreementReference: string | null;
  readonly coveredFrom: string;
  readonly coveredProgramId: string | null;
  readonly coveredUntil: string | null;
  readonly coveredWorkplace: string | null;
  readonly isActive: boolean;
  readonly notarized: boolean;
  readonly slug: string;
}

const coveredScopeMatches = (
  coveredValue: string | null | undefined,
  scopeValue: string | null | undefined
) =>
  scopeValue === undefined ||
  coveredValue === null ||
  coveredValue === undefined ||
  coveredValue === scopeValue;

const moaScopeMatches = (
  coverage: MoaCoverageFact,
  scope: MoaCoverageScope | undefined
) =>
  scope === undefined ||
  (coveredScopeMatches(coverage.coveredProgramId, scope.programId) &&
    coveredScopeMatches(coverage.coveredWorkplace, scope.workplace));

export const moaCoverageValidOn = (
  coverage: MoaCoverageFact,
  date: string,
  scope?: MoaCoverageScope
) =>
  coverage.isActive &&
  coverage.notarized &&
  coverage.coveredFrom <= date &&
  (coverage.coveredUntil === null || date <= coverage.coveredUntil) &&
  moaScopeMatches(coverage, scope);

export const moaCoveredAtPlacementStart = (input: {
  coverages: readonly MoaCoverageFact[];
  officialStartDate: string | null;
  scope?: MoaCoverageScope | undefined;
}) =>
  input.officialStartDate !== null &&
  input.coverages.some((coverage) =>
    moaCoverageValidOn(coverage, input.officialStartDate ?? "", input.scope)
  );

export const moaRecordingAllowedOn = (input: {
  coverages: readonly MoaCoverageFact[];
  date: string;
  officialStartDate: string | null;
  scope?: MoaCoverageScope | undefined;
}) => {
  if (
    moaCoveredAtPlacementStart({
      coverages: input.coverages,
      officialStartDate: input.officialStartDate,
      scope: input.scope,
    })
  ) {
    return true;
  }

  return input.coverages.some((coverage) =>
    moaCoverageValidOn(coverage, input.date, input.scope)
  );
};

export interface PlacementHoldFact {
  readonly endsOn: string | null;
  readonly startsOn: string;
  readonly status: "active" | "released";
}

export const placementHeldOn = (
  holds: readonly PlacementHoldFact[],
  date: string
) =>
  holds.some(
    (hold) =>
      hold.status === "active" &&
      hold.startsOn <= date &&
      (hold.endsOn === null || date <= hold.endsOn)
  );

export type RecordingBlockedReason =
  | "placement_closed"
  | "placement_paused"
  | "formal_hold"
  | "moa_coverage_missing";

export const placementIsClosed = (status: string) =>
  status === "completed" || status === "cancelled" || status === "terminated";

export const recordingBlockedReason = (input: {
  coverages: readonly MoaCoverageFact[];
  date: string;
  holds: readonly PlacementHoldFact[];
  officialStartDate: string | null;
  placementStatus: string;
  scope?: MoaCoverageScope | undefined;
}) => {
  if (placementIsClosed(input.placementStatus)) {
    return "placement_closed" satisfies RecordingBlockedReason;
  }

  if (input.placementStatus === "inactive") {
    return "placement_paused" satisfies RecordingBlockedReason;
  }

  if (placementHeldOn(input.holds, input.date)) {
    return "formal_hold" satisfies RecordingBlockedReason;
  }

  if (
    !moaRecordingAllowedOn({
      coverages: input.coverages,
      date: input.date,
      officialStartDate: input.officialStartDate,
      scope: input.scope,
    })
  ) {
    return "moa_coverage_missing" satisfies RecordingBlockedReason;
  }

  return null;
};

export const recordingBlockedMessage = (reason: RecordingBlockedReason) => {
  if (reason === "placement_closed") {
    return "This placement is closed. Work records are read-only.";
  }

  if (reason === "placement_paused") {
    return "This placement is paused. Work records are read-only until it resumes.";
  }

  if (reason === "formal_hold") {
    return "A formal hold covers this date. Choose an authorized duty date.";
  }

  return "Your adviser must confirm valid notarized MOA coverage for this date before you can record work.";
};

export interface PlacementCreditTimeFact {
  readonly renderedMinutes: number;
  readonly status: string;
  readonly workDate: string;
}

export interface OvertimeAuthorizationFact {
  readonly coveredFrom: string;
  readonly coveredUntil: string | null;
  readonly id: string;
  readonly maxMinutes: number | null;
  readonly status: "pending" | "approved" | "denied";
}

export interface PlacementCreditFacts {
  readonly carryOverMinutes: number;
  readonly creditCeilingMinutes: number | null;
  readonly dailyLimitMinutes: number;
  readonly initialRequirementsCleared: boolean;
  readonly moaCoverageConfirmed: boolean;
  readonly overtimeAuthorizations: readonly OvertimeAuthorizationFact[];
  readonly pefAttained?: boolean;
  readonly pefThresholdMinutes: number | null;
  readonly targetMinutes: number | null;
  readonly timeRecords: readonly PlacementCreditTimeFact[];
}

export interface PlacementCreditSummary {
  readonly actualRenderedMinutes: number;
  readonly approvedOvertimeMinutes: number;
  readonly approvedRenderedMinutes: number;
  readonly authorizedOvertimeMinutes: number;
  readonly creditWithheldMinutes: number;
  readonly deniedOvertimeMinutes: number;
  readonly excessOverTargetMinutes: number;
  readonly officialMinutes: number;
  readonly pendingOvertimeMinutes: number;
  readonly pefUnlocked: boolean;
  readonly progressPercent: number | null;
  readonly regularApprovedMinutes: number;
  readonly remainingMinutes: number | null;
  readonly verifiedMinutes: number;
}

const dateKeyOf = (workDate: string) => workDate.slice(0, 10);

const dateInRange = (
  date: string,
  coveredFrom: string,
  coveredUntil: string | null
) => coveredFrom <= date && (coveredUntil === null || date <= coveredUntil);

const compareText = (left: string, right: string) => {
  if (left < right) {
    return -1;
  }

  if (left > right) {
    return 1;
  }

  return 0;
};

const allocateApproval = (
  approval: OvertimeAuthorizationFact,
  remainingByDate: Map<string, number>
) => {
  let cap = approval.maxMinutes ?? Number.POSITIVE_INFINITY;

  if (cap <= 0) {
    return 0;
  }

  let authorized = 0;

  const dates = [...remainingByDate.keys()]
    .filter((date) =>
      dateInRange(date, approval.coveredFrom, approval.coveredUntil)
    )
    .toSorted(compareText);

  for (const date of dates) {
    const minutes = remainingByDate.get(date) ?? 0;
    const take = Math.min(minutes, cap);

    if (take <= 0) {
      continue;
    }

    authorized += take;
    cap -= take;

    const next = minutes - take;

    if (next <= 0) {
      remainingByDate.delete(date);
    } else {
      remainingByDate.set(date, next);
    }

    if (cap <= 0) {
      break;
    }
  }

  return authorized;
};

const allocateOvertime = (input: {
  approvals: readonly OvertimeAuthorizationFact[];
  denials: readonly OvertimeAuthorizationFact[];
  excessByDate: ReadonlyMap<string, number>;
}) => {
  const remainingByDate = new Map<string, number>();

  for (const [date, minutes] of input.excessByDate) {
    if (minutes > 0) {
      remainingByDate.set(date, minutes);
    }
  }

  let authorized = 0;

  const sortedApprovals = [...input.approvals].toSorted((left, right) => {
    if (left.coveredFrom !== right.coveredFrom) {
      return compareText(left.coveredFrom, right.coveredFrom);
    }

    return compareText(left.id, right.id);
  });

  for (const approval of sortedApprovals) {
    authorized += allocateApproval(approval, remainingByDate);
  }

  let denied = 0;
  let pending = 0;

  for (const [date, minutes] of remainingByDate) {
    const deniedCovered = input.denials.some((authorization) =>
      dateInRange(date, authorization.coveredFrom, authorization.coveredUntil)
    );

    if (deniedCovered) {
      denied += minutes;
    } else {
      pending += minutes;
    }
  }

  return { authorized, denied, pending };
};

const roundPercent = (official: number, target: number) =>
  Math.min(100, Math.round((official / target) * 10_000) / 100);

export const computePlacementCredit = (input: PlacementCreditFacts) => {
  const nonVoided = input.timeRecords.filter(
    (record) => record.status !== "voided"
  );

  const approved = input.timeRecords.filter(
    (record) => record.status === "approved"
  );

  const actualRenderedMinutes = nonVoided.reduce(
    (total, record) => total + Math.max(0, record.renderedMinutes),
    0
  );

  const approvedByDate = new Map<string, number>();

  for (const record of approved) {
    const date = dateKeyOf(record.workDate);

    approvedByDate.set(
      date,
      (approvedByDate.get(date) ?? 0) + Math.max(0, record.renderedMinutes)
    );
  }

  let regularApprovedMinutes = 0;
  const excessByDate = new Map<string, number>();

  for (const [date, minutes] of approvedByDate) {
    regularApprovedMinutes += Math.min(minutes, input.dailyLimitMinutes);
    const excess = Math.max(0, minutes - input.dailyLimitMinutes);

    if (excess > 0) {
      excessByDate.set(date, excess);
    }
  }

  const approvedOvertimeMinutes = [...excessByDate.values()].reduce(
    (total, minutes) => total + minutes,
    0
  );

  const approvals = input.overtimeAuthorizations.filter(
    (authorization) => authorization.status === "approved"
  );

  const denials = input.overtimeAuthorizations.filter(
    (authorization) => authorization.status === "denied"
  );

  const allocation = allocateOvertime({
    approvals,
    denials,
    excessByDate,
  });

  return finishSummary(input, {
    actualRenderedMinutes,
    approvedOvertimeMinutes,
    approvedRenderedMinutes: approved.reduce(
      (total, record) => total + Math.max(0, record.renderedMinutes),
      0
    ),
    authorizedOvertimeMinutes: allocation.authorized,
    deniedOvertimeMinutes: allocation.denied,
    pendingOvertimeMinutes: allocation.pending,
    regularApprovedMinutes,
  });
};

const finishSummary = (
  input: PlacementCreditFacts,
  parts: {
    actualRenderedMinutes: number;
    approvedOvertimeMinutes: number;
    approvedRenderedMinutes: number;
    authorizedOvertimeMinutes: number;
    deniedOvertimeMinutes: number;
    pendingOvertimeMinutes: number;
    regularApprovedMinutes: number;
  }
) => {
  const verifiedMinutes =
    parts.regularApprovedMinutes + parts.authorizedOvertimeMinutes;

  const eligibleMinutes = input.carryOverMinutes + verifiedMinutes;

  const capped = Math.min(
    eligibleMinutes,
    input.creditCeilingMinutes ?? Number.POSITIVE_INFINITY
  );

  const creditEligible =
    input.initialRequirementsCleared && input.moaCoverageConfirmed;

  const officialMinutes = creditEligible ? Math.max(0, capped) : 0;

  const remainingMinutes =
    input.targetMinutes === null
      ? null
      : Math.max(0, input.targetMinutes - officialMinutes);

  const excessOverTargetMinutes =
    input.targetMinutes === null
      ? 0
      : Math.max(0, officialMinutes - input.targetMinutes);

  const progressPercent =
    input.targetMinutes === null || input.targetMinutes <= 0
      ? null
      : roundPercent(officialMinutes, input.targetMinutes);

  const summary: PlacementCreditSummary = {
    actualRenderedMinutes: parts.actualRenderedMinutes,
    approvedOvertimeMinutes: parts.approvedOvertimeMinutes,
    approvedRenderedMinutes: parts.approvedRenderedMinutes,
    authorizedOvertimeMinutes: parts.authorizedOvertimeMinutes,
    creditWithheldMinutes: creditEligible ? 0 : Math.max(0, capped),
    deniedOvertimeMinutes: parts.deniedOvertimeMinutes,
    excessOverTargetMinutes,
    officialMinutes,
    pendingOvertimeMinutes: parts.pendingOvertimeMinutes,
    pefUnlocked:
      input.pefAttained === true ||
      (input.pefThresholdMinutes !== null &&
        input.pefThresholdMinutes > 0 &&
        officialMinutes >= input.pefThresholdMinutes),
    progressPercent,
    regularApprovedMinutes: parts.regularApprovedMinutes,
    remainingMinutes,
    verifiedMinutes,
  };

  return summary;
};

export const moaProposalKindSchema = Schema.Literals([
  "revision",
  "company_terms",
]);

export const moaProposalDecisionSchema = Schema.Literals(["approve", "reject"]);
export const overtimeDecisionSchema = Schema.Literals(["approve", "deny"]);
