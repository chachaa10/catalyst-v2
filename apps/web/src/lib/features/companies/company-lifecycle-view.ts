export interface LifecycleEvidenceGap {
  message?: string;
  name: string;
  reason: string;
}

export const companyStatusTone = (status: string) => {
  if (status === "verified") {
    return "success" as const;
  }

  if (status === "rejected") {
    return "danger" as const;
  }

  if (status === "pending_verification" || status === "needs_revision") {
    return "warning" as const;
  }

  return "neutral" as const;
};

export const companyStatusLabel = (
  labels: Record<string, string>,
  status: string
) => labels[status] ?? status;

export const companyRestrictionLabels = (company: {
  evidenceRestricted: boolean;
  postingTakedowns: number;
  suspended?: boolean;
}) => [
  ...(company.suspended === true ? ["Suspended"] : []),
  ...(company.postingTakedowns > 0
    ? [
        `${company.postingTakedowns} active posting takedown${company.postingTakedowns === 1 ? "" : "s"}`,
      ]
    : []),
  ...(company.evidenceRestricted ? ["Evidence restricted"] : []),
];

export const restorationDescription = (company: {
  evidenceGaps: readonly LifecycleEvidenceGap[];
  name: string;
}) => {
  const gapSummary = company.evidenceGaps
    .map((gap) => gap.message ?? `${gap.name} (${gap.reason})`)
    .map((text) => text.replace(/\.$/u, ""))
    .join(", ");

  return company.evidenceGaps.length > 0
    ? `Restoring ${company.name} requests only missing, expired, or outdated evidence: ${gapSummary}. Separate restrictions remain in place.`
    : `Restoring ${company.name} reuses the previous approval because all applicable evidence is valid. Separate restrictions remain in place.`;
};

export const formatManilaDateTime = (value: string | null | undefined) => {
  if (value === null || value === undefined) {
    return "Not recorded";
  }

  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(value));
};

const actionLabels = new Map<string, string>([
  ["company.archive", "Company archived"],
  ["company.decide", "Company decision recorded"],
  ["company.profile.update", "Public profile updated"],
  ["company.restore", "Company restored"],
  ["company.restore.complete", "Restoration evidence approved"],
  ["company.signup", "Company registered"],
  ["company.duplicate.confirm", "Duplicate confirmed"],
  ["company.duplicate.dismiss", "Duplicate dismissed"],
  ["company.representative_vacancy", "Representative vacancy"],
  ["verification.claim.submit", "Claim submitted"],
  ["verification.change.submit", "Protected change submitted"],
  ["verification.replacement.submit", "Representative replacement submitted"],
  ["verification.registration.approve", "Registration approved"],
  ["verification.registration.reject", "Registration rejected"],
  [
    "verification.registration.revision",
    "Registration returned for correction",
  ],
  ["verification.authority.approve", "Company request approved"],
  ["verification.authority.reject", "Company request rejected"],
  ["verification.evidence.approve", "Evidence approved"],
  ["verification.evidence.reject", "Evidence rejected"],
  ["verification.evidence.revision", "Evidence returned for correction"],
]);

export const companyActionLabel = (action: string) => {
  const known = actionLabels.get(action);

  if (known !== undefined) {
    return known;
  }

  const last = action.split(".").at(-1) ?? action;

  return `${last.charAt(0).toUpperCase()}${last.slice(1).replaceAll("_", " ")}`;
};
