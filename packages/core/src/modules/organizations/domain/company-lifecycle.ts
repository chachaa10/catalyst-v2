export const companyLifecycleStates = [
  "pending_verification",
  "needs_revision",
  "verified",
  "rejected",
  "archived",
] as const;

export type CompanyLifecycleState = (typeof companyLifecycleStates)[number];

export const companyLifecycleStateLabels: Record<
  CompanyLifecycleState,
  string
> = {
  archived: "Archived",
  needs_revision: "Needs revision",
  pending_verification: "Pending verification",
  rejected: "Rejected",
  verified: "Verified",
};

export const lifecycleStateOf: (input: {
  archivedAt: Date | null;
  status: string;
}) => CompanyLifecycleState = (input) => {
  if (input.archivedAt !== null || input.status === "archived") {
    return "archived";
  }

  if (input.status === "needs_revision") {
    return "needs_revision";
  }

  if (input.status === "rejected") {
    return "rejected";
  }

  if (input.status === "verified" || input.status === "suspended") {
    return "verified";
  }

  return "pending_verification";
};

export const archiveBlockerCodes = [
  "active_posting",
  "unresolved_application",
  "unresolved_offer",
  "ongoing_internal_placement",
  "ongoing_external_placement",
  "pending_verification_request",
  "pending_replacement_request",
] as const;

export type ArchiveBlockerCode = (typeof archiveBlockerCodes)[number];

export interface ArchiveBlockerFacts {
  activePostings: number;
  ongoingExternalPlacements: number;
  ongoingInternalPlacements: number;
  pendingReplacementRequests: number;
  pendingVerificationRequests: number;
  unresolvedApplications: number;
  unresolvedOffers: number;
}

export const archiveBlockerLabels: Record<ArchiveBlockerCode, string> = {
  active_posting: "An active posting still uses this company.",
  ongoing_external_placement:
    "An ongoing external placement still uses this company.",
  ongoing_internal_placement:
    "An ongoing internal placement still uses this company.",
  pending_replacement_request:
    "A replacement request for this company is still pending.",
  pending_verification_request:
    "A verification request for this company is still pending.",
  unresolved_application: "An unresolved application still uses this company.",
  unresolved_offer: "An unresolved offer still uses this company.",
};

export const archiveBlockersFor = (facts: ArchiveBlockerFacts) => {
  const blockers: ArchiveBlockerCode[] = [];

  if (facts.activePostings > 0) {
    blockers.push("active_posting");
  }

  if (facts.unresolvedApplications > 0) {
    blockers.push("unresolved_application");
  }

  if (facts.unresolvedOffers > 0) {
    blockers.push("unresolved_offer");
  }

  if (facts.ongoingInternalPlacements > 0) {
    blockers.push("ongoing_internal_placement");
  }

  if (facts.ongoingExternalPlacements > 0) {
    blockers.push("ongoing_external_placement");
  }

  if (facts.pendingVerificationRequests > 0) {
    blockers.push("pending_verification_request");
  }

  if (facts.pendingReplacementRequests > 0) {
    blockers.push("pending_replacement_request");
  }

  return blockers;
};

export const restorationEvidenceGapReasons = [
  "missing",
  "expired",
  "outdated",
] as const;

export type RestorationEvidenceGapReason =
  (typeof restorationEvidenceGapReasons)[number];

export interface RestorationEvidenceRuleFacts {
  applicability: string;
  id: string;
  name: string;
  organizationTypes: string;
  required: boolean;
  trackExpiry: boolean;
  version: number;
}

export interface RestorationEvidenceObligationFacts {
  expiry: Date | null;
  id: string;
  name: string;
  required: boolean;
  ruleId: string;
  submitted: Date | null;
}

export interface RestorationEvidenceGap {
  name: string;
  obligationId: string | null;
  reason: RestorationEvidenceGapReason;
  ruleId: string;
  ruleVersion: number;
}

const latestRequiredRulesByName = (
  rules: readonly RestorationEvidenceRuleFacts[]
) => {
  const latest = new Map<string, RestorationEvidenceRuleFacts>();

  for (const rule of rules) {
    const current = latest.get(rule.name);

    if (current === undefined || rule.version > current.version) {
      latest.set(rule.name, rule);
    }
  }

  return [...latest.values()]
    .filter((rule) => rule.required)
    .toSorted((left, right) => left.name.localeCompare(right.name));
};

export const restorationEvidenceGaps = (input: {
  obligations: readonly RestorationEvidenceObligationFacts[];
  rules: readonly RestorationEvidenceRuleFacts[];
  today: Date;
}) => {
  const obligations = new Map(
    input.obligations.map((obligation) => [obligation.name, obligation])
  );

  const gaps: RestorationEvidenceGap[] = [];

  for (const rule of latestRequiredRulesByName(input.rules)) {
    const obligation = obligations.get(rule.name);

    if (obligation === undefined) {
      gaps.push({
        name: rule.name,
        obligationId: null,
        reason: "missing",
        ruleId: rule.id,
        ruleVersion: rule.version,
      });
      continue;
    }

    if (
      obligation.ruleId !== rule.id ||
      obligation.required !== rule.required ||
      !obligation.required
    ) {
      gaps.push({
        name: rule.name,
        obligationId: obligation.id,
        reason: "outdated",
        ruleId: rule.id,
        ruleVersion: rule.version,
      });
      continue;
    }

    if (!rule.trackExpiry) {
      continue;
    }

    if (obligation.expiry === null) {
      gaps.push({
        name: rule.name,
        obligationId: obligation.id,
        reason: "missing",
        ruleId: rule.id,
        ruleVersion: rule.version,
      });
      continue;
    }

    if (obligation.expiry.getTime() < input.today.getTime()) {
      gaps.push({
        name: rule.name,
        obligationId: obligation.id,
        reason: "expired",
        ruleId: rule.id,
        ruleVersion: rule.version,
      });
    }
  }

  return gaps;
};

export type RestorationOutcome =
  | "reuse_approval"
  | "request_evidence"
  | "restore_previous";

export interface RestorationPlan {
  approvalReused: boolean;
  outcome: RestorationOutcome;
  restorationPending: boolean;
  status: string;
}

export const restorationPlanFor = (input: {
  evidenceGaps: readonly RestorationEvidenceGap[];
  previousStatus: string;
}) => {
  if (input.previousStatus !== "verified") {
    return {
      approvalReused: false,
      outcome: "restore_previous",
      restorationPending: false,
      status:
        input.previousStatus === "draft"
          ? "pending_verification"
          : input.previousStatus,
    };
  }

  if (input.evidenceGaps.length > 0) {
    return {
      approvalReused: false,
      outcome: "request_evidence",
      restorationPending: true,
      status: "needs_revision",
    };
  }

  return {
    approvalReused: true,
    outcome: "reuse_approval",
    restorationPending: false,
    status: "verified",
  };
};

export const companyEvidenceCurrentAt = (
  obligations: readonly {
    expiry: Date | null;
    required: boolean;
    trackExpiry: boolean;
  }[],
  today: Date
) =>
  obligations.every(
    (obligation) =>
      !obligation.required ||
      !obligation.trackExpiry ||
      (obligation.expiry !== null &&
        obligation.expiry.getTime() >= today.getTime())
  );

export const companyEvidenceGapMessage = (
  gap: Pick<RestorationEvidenceGap, "name" | "reason">
) => {
  if (gap.reason === "expired") {
    return `${gap.name}: renewed evidence has expired.`;
  }

  if (gap.reason === "outdated") {
    return `${gap.name}: the evidence requirement changed.`;
  }

  return `${gap.name}: required evidence is missing.`;
};
