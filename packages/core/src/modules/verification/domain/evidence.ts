export const evidenceGraceDays = 30;
export const evidenceExtensionDays = 7;
export const evidenceReminderDays = [30, 14, 7];
export const evidenceFormats = ["JPEG", "PNG"];

export const evidenceRejectionCategories = [
  "False documents",
  "Unverifiable business",
  "Invalid authority",
  "School ineligibility",
  "Confirmed duplicate",
  "Suspected fraud",
  "Serious violation",
  "Other",
] as const;

export const evidenceFormatChoices = ["JPEG", "PNG", "JPEG,PNG"];

export const evidenceApplicabilities = [
  "new_application",
  "existing_company",
  "all",
];

export const evidenceApplicabilityLabels = {
  all: "All companies",
  existing_company: "Existing companies",
  new_application: "New applications",
};

export const evidenceDayMs = 86_400_000;

export const evidenceToday = (now: Date) =>
  new Date(
    Math.floor((now.getTime() + 8 * 3_600_000) / evidenceDayMs) * evidenceDayMs
  );

export const addEvidenceDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * evidenceDayMs);

export const evidenceDateKey = (date: Date) => date.toISOString().slice(0, 10);

export const evidenceDateFromInput = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/u.test(value) ? new Date(`${value}T00:00:00Z`) : null;

export interface EvidenceObligationFacts {
  corrections: number;
  extensionStart: Date | null;
  expiry: Date | null;
  pending: boolean;
  required: boolean;
  submitted: Date | null;
}

export const evidenceGraceEnd = (expiry: Date) =>
  addEvidenceDays(expiry, evidenceGraceDays);

export const evidenceCorrectionEnd = (extensionStart: Date) =>
  addEvidenceDays(extensionStart, evidenceExtensionDays);

const timedRenewal = (facts: EvidenceObligationFacts) =>
  facts.expiry !== null &&
  facts.submitted !== null &&
  facts.submitted.getTime() <= evidenceGraceEnd(facts.expiry).getTime();

const correctionSubmission = (facts: EvidenceObligationFacts) => {
  const start = facts.extensionStart;

  return (
    facts.corrections === 1 &&
    start !== null &&
    facts.submitted !== null &&
    facts.submitted.getTime() >= start.getTime() &&
    facts.submitted.getTime() <= evidenceCorrectionEnd(start).getTime()
  );
};

export const evidenceRestrictedAt = (
  facts: EvidenceObligationFacts,
  today: Date
) => {
  if (!facts.required || facts.expiry === null) {
    return false;
  }

  const graceEnd = evidenceGraceEnd(facts.expiry);

  if (today.getTime() <= graceEnd.getTime()) {
    return false;
  }

  if (facts.pending) {
    return !(timedRenewal(facts) || correctionSubmission(facts));
  }

  const start = facts.extensionStart;

  return !(
    facts.corrections === 1 &&
    start !== null &&
    today.getTime() <= evidenceCorrectionEnd(start).getTime()
  );
};

export const evidenceStatusAt = (
  facts: EvidenceObligationFacts,
  today: Date
) => {
  if (!facts.required) {
    return "optional";
  }

  if (facts.expiry === null) {
    return "awaiting_evidence";
  }

  if (today.getTime() <= facts.expiry.getTime()) {
    return "current";
  }

  if (today.getTime() <= evidenceGraceEnd(facts.expiry).getTime()) {
    return "grace_period";
  }

  if (!evidenceRestrictedAt(facts, today)) {
    if (facts.pending) {
      return correctionSubmission(facts) ? "correction_review" : "under_review";
    }

    return "correction_window";
  }

  return "restricted";
};

export const evidenceDeadlineAt = (facts: EvidenceObligationFacts) => {
  const { expiry, extensionStart, corrections } = facts;

  if (expiry === null) {
    return null;
  }

  if (corrections === 1 && extensionStart !== null) {
    return evidenceCorrectionEnd(extensionStart);
  }

  return evidenceGraceEnd(expiry);
};

export const evidenceReminderDayFor = (expiry: Date, today: Date) => {
  const days = Math.round((expiry.getTime() - today.getTime()) / evidenceDayMs);

  return evidenceReminderDays.includes(days) ? days : null;
};

export const evidenceReturnState = (
  facts: EvidenceObligationFacts,
  today: Date
) => {
  const graceEnd =
    facts.expiry === null ? null : evidenceGraceEnd(facts.expiry);

  const timely =
    facts.expiry !== null &&
    facts.submitted !== null &&
    graceEnd !== null &&
    facts.submitted.getTime() <= graceEnd.getTime();

  const afterGrace = graceEnd !== null && today.getTime() > graceEnd.getTime();
  const grantsWindow = facts.corrections === 0 && timely && afterGrace;

  return {
    corrections: facts.corrections + 1,
    extensionStart: grantsWindow ? today : facts.extensionStart,
  };
};

export const evidenceReturnWindowEnd = (
  state: ReturnType<typeof evidenceReturnState>
) =>
  state.extensionStart === null
    ? null
    : evidenceCorrectionEnd(state.extensionStart);

export const normalizeEvidenceFormats = (value: string) => {
  const tokens = [
    ...new Set(
      value
        .split(",")
        .map((item) => item.trim().toUpperCase())
        .map((item) => (item === "JPG" ? "JPEG" : item))
        .filter((item) => item.length > 0)
    ),
  ].toSorted();

  const allowed = tokens.every((item) => item === "JPEG" || item === "PNG");

  return allowed && tokens.length > 0 ? tokens.join(",") : "";
};

export const ruleMatchesOrganization = (
  organizationTypes: string,
  organization: string
) => {
  const types = organizationTypes
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0);

  const target = organization.trim().toLowerCase();

  return (
    types.length === 0 ||
    types.includes("*") ||
    types.includes("all") ||
    types.includes(target)
  );
};

export const ruleAppliesToNewApplication = (input: {
  applicability: string;
  organization: string;
  organizationTypes: string;
}) =>
  (input.applicability === "new_application" ||
    input.applicability === "all") &&
  ruleMatchesOrganization(input.organizationTypes, input.organization);

export const companyEvidenceRestrictedAt = (
  obligations: readonly EvidenceObligationFacts[],
  today: Date
) => obligations.some((item) => evidenceRestrictedAt(item, today));

export const companyEvidenceCurrentAt = (
  obligations: readonly {
    expiry: Date | null;
    required: boolean;
    trackExpiry: boolean;
  }[],
  today: Date
) =>
  obligations.every(
    (item) =>
      !item.required ||
      !item.trackExpiry ||
      (item.expiry !== null && item.expiry.getTime() >= today.getTime())
  );
