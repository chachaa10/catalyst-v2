const humanize = (value: string) => {
  const spaced = value.replaceAll(/[_-]+/gu, " ").trim().toLowerCase();

  if (spaced.length === 0) {
    return value;
  }

  return `${spaced.charAt(0).toUpperCase()}${spaced.slice(1)}`;
};

const duplicateReasonLabels = new Map([
  ["address", "Same registered address"],
  ["branches", "Shared branch address"],
  ["contact_email", "Same business email"],
  ["contact_phone", "Same business phone"],
  ["email_domain", "Same business email domain"],
  ["identifier", "Same registration number"],
  ["name", "Similar registered name"],
]);

export const duplicateReasonLabel = (reason: string) =>
  duplicateReasonLabels.get(reason) ?? humanize(reason);

const verificationStatusLabels = new Map([
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["resubmitted", "Resubmitted"],
  ["revision", "Awaiting revision"],
  ["reviewing", "Under review"],
  ["submitted", "Submitted"],
  ["withdrawn", "Withdrawn"],
]);

export const verificationStatusLabel = (status: string) =>
  verificationStatusLabels.get(status) ?? humanize(status);

const historyActionLabels = new Map([
  ["approve", "Approved"],
  ["reject", "Rejected"],
  ["resubmit", "Resubmitted"],
  ["revision", "Returned for correction"],
  ["submit", "Submitted"],
  ["withdraw", "Withdrawn"],
]);

export const historyActionLabel = (action: string) =>
  historyActionLabels.get(action) ?? humanize(action);

const registrationStatusLabels = new Map([
  ["submitted", "Submitted"],
  ["reviewing", "Under review"],
  ["revision", "Needs revision"],
  ["resubmitted", "Resubmitted"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["withdrawn", "Withdrawn"],
]);

export const registrationStatusLabel = (status: string) =>
  registrationStatusLabels.get(status) ?? humanize(status);

export const isRegistrationCorrecting = (status: string | undefined) =>
  status === "revision";

export const isRegistrationWaiting = (status: string | undefined) =>
  status === "submitted" || status === "reviewing" || status === "resubmitted";

export const registrationFormValues = (source: {
  defaults: Record<string, string>;
  submitted: Record<string, string>;
  draft: Record<string, string>;
}) => ({ ...source.defaults, ...source.submitted, ...source.draft });

export const reviewDateFormatter = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeZone: "Asia/Manila",
});

export const decisionOptions = (proposal: boolean) => [
  {
    value: "approve",
    label: proposal ? "Verify host" : "Approve company and authority",
  },
  {
    value: "revision",
    label: proposal ? "Return for correction" : "Return whole package",
  },
  {
    value: "reject",
    label: proposal ? "Reject host" : "Reject registration",
  },
];

export const categoryOptions = (
  categories: readonly string[],
  proposal: boolean
) =>
  categories.flatMap((value) =>
    !proposal || value !== "Invalid authority" ? [{ label: value, value }] : []
  );

export const previewItemFor = (selected: string) =>
  ["fullName", "jobTitle", "authority"].includes(selected)
    ? "authority"
    : "business";

export const registrationPreviewHref = (
  base: string,
  reference: string,
  revision: number,
  item: string
) =>
  `${base}?${new URLSearchParams({
    reference,
    revision: String(revision),
    item,
  })}`;
