const humanize = (value: string) => {
  const spaced = value.replaceAll(/[_-]+/gu, " ").trim().toLowerCase();

  if (spaced.length === 0) {
    return value;
  }

  return `${spaced.charAt(0).toUpperCase()}${spaced.slice(1)}`;
};

export const queueViews = new Map([
  ["all", "All requests"],
  ["unassigned", "Unassigned"],
  ["mine", "My reviews"],
  ["revision", "Awaiting revision"],
  ["resubmitted", "Resubmitted"],
  ["completed", "Completed"],
]);

export const queueKinds = new Map([
  ["registration", "New company registration"],
  ["proposal", "Student external host proposal"],
  ["claim", "Company claim"],
  ["replacement", "Representative replacement"],
  ["change", "Protected change"],
  ["renewal", "Document renewal"],
]);

export const queueStatuses = new Map([
  ["submitted", "Submitted"],
  ["reviewing", "Under review"],
  ["revision", "Awaiting revision"],
  ["resubmitted", "Resubmitted"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["withdrawn", "Withdrawn"],
]);

export const queueKindLabel = (kind: string) =>
  queueKinds.get(kind) ?? humanize(kind);

export const queueStatusLabel = (status: string) =>
  queueStatuses.get(status) ?? humanize(status);

export const choiceOptions = (values: Map<string, string>) =>
  [...values].map(([value, label]) => ({ value, label }));

export const auditorOptions = (
  auditors: readonly { id: string; name: string }[]
) => auditors.map((auditor) => ({ value: auditor.id, label: auditor.name }));

export const queueFilterFields = (
  auditors: readonly { id: string; name: string }[]
) => [
  { name: "kind", label: "Request type", items: choiceOptions(queueKinds) },
  { name: "status", label: "Status", items: choiceOptions(queueStatuses) },
  {
    name: "assigned",
    label: "Assigned Auditor",
    items: auditorOptions(auditors),
  },
];

export const queueReviewAction = (row: {
  kind: string;
  myStatus: string | null | undefined;
}) => {
  if (row.myStatus !== "reviewing" && row.myStatus !== "resubmitted") {
    return null;
  }

  if (row.kind === "registration" || row.kind === "proposal") {
    return {
      label:
        row.kind === "proposal"
          ? "Review external host"
          : "Review registration",
      path: "auditor/registration" as const,
    };
  }

  if (row.kind === "renewal") {
    return { label: "Review renewal", path: "auditor/evidence" as const };
  }

  if (
    row.kind === "claim" ||
    row.kind === "replacement" ||
    row.kind === "change"
  ) {
    return { label: "Review request", path: "auditor/authority" as const };
  }

  return null;
};
