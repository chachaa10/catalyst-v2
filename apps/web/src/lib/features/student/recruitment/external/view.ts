import type { StatusTone } from "#lib/components/shared/types.ts";
import { formatStudentDateTime } from "#lib/features/student/format.ts";

import type { ExternalRequestDetailView } from "./types.ts";

type HistoryMetadataValue = string | number | boolean | string[] | null;

const isHistoryString = (
  value: HistoryMetadataValue | undefined
): value is string => typeof value === "string";

const isHistoryNumber = (
  value: HistoryMetadataValue | undefined
): value is number => typeof value === "number";

const isHistoryBoolean = (
  value: HistoryMetadataValue | undefined
): value is boolean => typeof value === "boolean";

export const evidenceTypeOptions = [
  { label: "Acceptance letter", value: "acceptance_letter" },
  { label: "Job offer", value: "job_offer" },
  { label: "Memorandum of Agreement", value: "moa" },
  { label: "Other acceptance evidence", value: "other" },
] as const;

export const steps = [
  { label: "Company", number: 1 },
  { label: "Internship", number: 2 },
  { label: "Supervisor", number: 3 },
  { label: "Documents and proof", number: 4 },
  { label: "Review and submit", number: 5 },
] as const;

export interface StatusMeta {
  readonly label: string;
  readonly tone: StatusTone;
}

const statusMetaMap = {
  approved: { label: "Approved", tone: "success" },
  confirmed: { label: "Confirmed", tone: "success" },
  draft: { label: "Draft", tone: "neutral" },
  needs_revision: { label: "Needs revision", tone: "attention" },
  rejected: { label: "Rejected", tone: "danger" },
  submitted: { label: "Submitted for review", tone: "active" },
  under_review: { label: "Under review", tone: "active" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
} satisfies Record<string, StatusMeta>;

const metaFrom = (map: Record<string, StatusMeta>, status: string) =>
  map[status];

const labelFrom = (map: Record<string, string>, value: string) => map[value];

export const externalStatusMeta = (status: string) => {
  const meta =
    metaFrom(statusMetaMap, status) ??
    ({ label: "Not set", tone: "neutral" } satisfies StatusMeta);

  return meta;
};

const companyReviewMetaMap = {
  approved: { label: "Company verified", tone: "success" },
  not_required: { label: "Existing verification accepted", tone: "success" },
  pending: { label: "Pending company verification", tone: "attention" },
  rejected: { label: "Company verification rejected", tone: "danger" },
  revision_requested: {
    label: "Company details need correction",
    tone: "attention",
  },
} satisfies Record<string, StatusMeta>;

export const companyReviewMeta = (status: string | null) => {
  const meta =
    status === null
      ? ({
          label: "Company review not started",
          tone: "neutral",
        } satisfies StatusMeta)
      : (metaFrom(companyReviewMetaMap, status) ??
        ({
          label: "Company review not set",
          tone: "neutral",
        } satisfies StatusMeta));

  return meta;
};

export const withdrawPreviousStatus = (request: ExternalRequestDetailView) => {
  const entry = request.history.find(
    (item) => item.action === "external.withdraw"
  );

  const value = entry?.metadata?.["previousStatus"];

  return isHistoryString(value) ? value : null;
};

const withdrawnAdviserMeta = (
  companyReviewStatus: string | null,
  previousStatus: string | null
) => {
  if (previousStatus === "draft") {
    return {
      label: "Withdrawn before submission",
      tone: "neutral",
    } satisfies StatusMeta;
  }

  if (previousStatus === "approved") {
    return {
      label: "Withdrawn after adviser approval",
      tone: "neutral",
    } satisfies StatusMeta;
  }

  if (previousStatus === "needs_revision") {
    return {
      label: "Withdrawn while corrections were requested",
      tone: "neutral",
    } satisfies StatusMeta;
  }

  if (previousStatus === "submitted" || previousStatus === "under_review") {
    if (
      companyReviewStatus === "pending" ||
      companyReviewStatus === "revision_requested" ||
      companyReviewStatus === null
    ) {
      return {
        label: "Withdrawn before adviser review",
        tone: "neutral",
      } satisfies StatusMeta;
    }

    return {
      label: "Withdrawn during adviser review",
      tone: "neutral",
    } satisfies StatusMeta;
  }

  return {
    label: "Withdrawn before confirmation",
    tone: "neutral",
  } satisfies StatusMeta;
};

const rejectedAdviserMeta = (companyReviewStatus: string | null) => {
  if (companyReviewStatus === "rejected") {
    return {
      label: "Adviser review not reached",
      tone: "neutral",
    } satisfies StatusMeta;
  }

  return { label: "Adviser rejected", tone: "danger" } satisfies StatusMeta;
};

export const adviserReviewMeta = (
  status: string,
  companyReviewStatus: string | null,
  previousStatus: string | null = null
) => {
  if (status === "draft") {
    return { label: "Not submitted yet", tone: "neutral" } satisfies StatusMeta;
  }

  if (status === "withdrawn") {
    return withdrawnAdviserMeta(companyReviewStatus, previousStatus);
  }

  if (status === "confirmed") {
    return {
      label: "Adviser review completed",
      tone: "success",
    } satisfies StatusMeta;
  }

  if (status === "approved") {
    return { label: "Adviser approved", tone: "success" } satisfies StatusMeta;
  }

  if (status === "rejected") {
    return rejectedAdviserMeta(companyReviewStatus);
  }

  if (status === "needs_revision") {
    return {
      label: "Adviser requested changes",
      tone: "attention",
    } satisfies StatusMeta;
  }

  if (
    status === "submitted" &&
    (companyReviewStatus === "pending" ||
      companyReviewStatus === "revision_requested")
  ) {
    return {
      label: "Waiting for company verification",
      tone: "neutral",
    } satisfies StatusMeta;
  }

  if (
    companyReviewStatus === "rejected" ||
    companyReviewStatus === "revision_requested"
  ) {
    return {
      label: "Company review needs attention",
      tone: "attention",
    } satisfies StatusMeta;
  }

  return {
    label: "Waiting for adviser review",
    tone: "active",
  } satisfies StatusMeta;
};

export interface ProgressStage {
  readonly current: boolean;
  readonly detail: string;
  readonly label: string;
  readonly state: "attention" | "current" | "done" | "ended" | "upcoming";
}

const submittedStageDetail = (request: ExternalRequestDetailView) =>
  request.submittedAt !== null && request.submittedAt.length > 0
    ? `Submitted ${formatStudentDateTime(request.submittedAt)}`
    : "Submitted for review";

const companyDoneDetail = (companyReviewStatus: string | null) =>
  companyReviewStatus === "not_required"
    ? "Existing verification accepted."
    : "Company verification approved.";

const adviserDoneDetail =
  "Adviser approved suitability, supervision and acceptance evidence.";

const companyUpcomingDetail = "Starts after you submit the request.";
const adviserUpcomingDetail = "Starts after company verification.";

const confirmationUpcomingDetail =
  "Starts after adviser approval and your acknowledgment.";

const stage = (
  label: string,
  detail: string,
  state: ProgressStage["state"],
  current = false
) => ({ current, detail, label, state });

const isCompanyVerified = (companyReviewStatus: string | null) =>
  companyReviewStatus === "approved" || companyReviewStatus === "not_required";

const submittedStageFor = (request: ExternalRequestDetailView) =>
  stage("Registration submitted", submittedStageDetail(request), "done");

const draftProgress = () => [
  stage(
    "Registration submitted",
    "Draft. Upload proof and submit when ready.",
    "current",
    true
  ),
  stage("Company verification", companyUpcomingDetail, "upcoming"),
  stage("Adviser review", adviserUpcomingDetail, "upcoming"),
  stage("Student confirmation", confirmationUpcomingDetail, "upcoming"),
];

const submittedProgress = (
  request: ExternalRequestDetailView,
  companyReview: string | null
) => {
  const submittedStage = submittedStageFor(request);

  if (isCompanyVerified(companyReview)) {
    return [
      submittedStage,
      stage("Company verification", companyDoneDetail(companyReview), "done"),
      stage(
        "Adviser review",
        "Adviser reviews suitability, supervision and acceptance evidence.",
        "current",
        true
      ),
      stage("Student confirmation", confirmationUpcomingDetail, "upcoming"),
    ];
  }

  if (companyReview === "rejected") {
    return [
      submittedStage,
      stage(
        "Company verification",
        "Company verification was rejected.",
        "attention",
        true
      ),
      stage(
        "Adviser review",
        "Not reached because company verification was rejected.",
        "upcoming"
      ),
      stage("Student confirmation", "Ended before confirmation.", "upcoming"),
    ];
  }

  const revision = companyReview === "revision_requested";

  return [
    submittedStage,
    stage(
      "Company verification",
      revision
        ? "Company Auditor requested corrections to the company record."
        : "Company Auditor reviews the company record.",
      revision ? "attention" : "current",
      true
    ),
    stage("Adviser review", adviserUpcomingDetail, "upcoming"),
    stage("Student confirmation", confirmationUpcomingDetail, "upcoming"),
  ];
};

const needsRevisionProgress = (
  request: ExternalRequestDetailView,
  companyReview: string | null
) => {
  const submittedStage = submittedStageFor(request);

  if (companyReview === "revision_requested" || companyReview === "rejected") {
    return [
      submittedStage,
      stage(
        "Company verification",
        companyReview === "rejected"
          ? "Company verification was rejected."
          : "Company Auditor requested corrections. Update the company step and resubmit.",
        "attention",
        true
      ),
      stage("Adviser review", adviserUpcomingDetail, "upcoming"),
      stage("Student confirmation", confirmationUpcomingDetail, "upcoming"),
    ];
  }

  if (!isCompanyVerified(companyReview)) {
    return [
      submittedStage,
      stage(
        "Company verification",
        "Company Auditor reviews the company record.",
        "current",
        true
      ),
      stage("Adviser review", adviserUpcomingDetail, "upcoming"),
      stage("Student confirmation", confirmationUpcomingDetail, "upcoming"),
    ];
  }

  return [
    submittedStage,
    stage("Company verification", companyDoneDetail(companyReview), "done"),
    stage(
      "Adviser review",
      "Adviser requested corrections. Update the affected sections and resubmit.",
      "attention",
      true
    ),
    stage("Student confirmation", confirmationUpcomingDetail, "upcoming"),
  ];
};

const approvedProgress = (
  request: ExternalRequestDetailView,
  companyReview: string | null
) => [
  submittedStageFor(request),
  stage("Company verification", companyDoneDetail(companyReview), "done"),
  stage("Adviser review", adviserDoneDetail, "done"),
  stage(
    "Student confirmation",
    "Acknowledge the approved terms to create the placement.",
    "current",
    true
  ),
];

const confirmedProgress = (
  request: ExternalRequestDetailView,
  companyReview: string | null
) => [
  submittedStageFor(request),
  stage("Company verification", companyDoneDetail(companyReview), "done"),
  stage("Adviser review", adviserDoneDetail, "done"),
  stage(
    "Student confirmation",
    "Placement created and competing records closed.",
    "done",
    true
  ),
];

const rejectedProgress = (
  request: ExternalRequestDetailView,
  companyReview: string | null
) => {
  const submittedStage = submittedStageFor(request);

  if (isCompanyVerified(companyReview)) {
    return [
      submittedStage,
      stage("Company verification", companyDoneDetail(companyReview), "done"),
      stage(
        "Adviser review",
        "Adviser rejected the request.",
        "attention",
        true
      ),
      stage("Student confirmation", "Ended before confirmation.", "upcoming"),
    ];
  }

  if (companyReview === "rejected") {
    return [
      submittedStage,
      stage(
        "Company verification",
        "Company verification was rejected.",
        "attention",
        true
      ),
      stage(
        "Adviser review",
        "Not reached because company verification was rejected.",
        "upcoming"
      ),
      stage("Student confirmation", "Ended before confirmation.", "upcoming"),
    ];
  }

  const pendingOrRevision =
    companyReview === "pending" || companyReview === "revision_requested";

  return [
    submittedStage,
    stage(
      "Company verification",
      pendingOrRevision
        ? "Company Auditor reviews the company record."
        : "Review did not reach company approval.",
      pendingOrRevision ? "attention" : "upcoming"
    ),
    stage("Adviser review", "Review ended before approval.", "attention", true),
    stage("Student confirmation", "Ended before confirmation.", "upcoming"),
  ];
};

const withdrawnBeforeSubmissionProgress = () => [
  stage(
    "Registration submitted",
    "Withdrawn before submission.",
    "ended",
    true
  ),
  stage(
    "Company verification",
    "Ended before company verification.",
    "upcoming"
  ),
  stage("Adviser review", "Ended before adviser review.", "upcoming"),
  stage("Student confirmation", "Ended before confirmation.", "upcoming"),
];

const withdrawnAfterApprovalProgress = (
  submittedStage: ProgressStage,
  companyReview: string | null
) => [
  submittedStage,
  stage("Company verification", companyDoneDetail(companyReview), "done"),
  stage("Adviser review", adviserDoneDetail, "done"),
  stage(
    "Student confirmation",
    "Withdrawn after adviser approval. No placement was created.",
    "ended",
    true
  ),
];

const withdrawnWhileRevisionProgress = (
  submittedStage: ProgressStage,
  companyReview: string | null
) => {
  if (companyReview === "revision_requested" || companyReview === "rejected") {
    return [
      submittedStage,
      stage(
        "Company verification",
        "Withdrawn while company corrections were requested.",
        "ended",
        true
      ),
      stage("Adviser review", "Ended before adviser approval.", "upcoming"),
      stage("Student confirmation", "Ended before confirmation.", "upcoming"),
    ];
  }

  return [
    submittedStage,
    stage("Company verification", companyDoneDetail(companyReview), "done"),
    stage(
      "Adviser review",
      "Withdrawn while adviser corrections were requested.",
      "ended",
      true
    ),
    stage("Student confirmation", "Ended before confirmation.", "upcoming"),
  ];
};

const withdrawnDuringReviewProgress = (
  submittedStage: ProgressStage,
  companyReview: string | null
) => {
  if (isCompanyVerified(companyReview)) {
    return [
      submittedStage,
      stage("Company verification", companyDoneDetail(companyReview), "done"),
      stage(
        "Adviser review",
        "Withdrawn during adviser review.",
        "ended",
        true
      ),
      stage("Student confirmation", "Ended before confirmation.", "upcoming"),
    ];
  }

  return [
    submittedStage,
    stage(
      "Company verification",
      companyReview === "revision_requested"
        ? "Withdrawn while company corrections were requested."
        : "Withdrawn during company verification.",
      "ended",
      true
    ),
    stage("Adviser review", "Ended before adviser review.", "upcoming"),
    stage("Student confirmation", "Ended before confirmation.", "upcoming"),
  ];
};

const withdrawnResolvedProgress = (
  submittedStage: ProgressStage,
  companyReview: string | null
) => {
  if (isCompanyVerified(companyReview)) {
    return [
      submittedStage,
      stage("Company verification", companyDoneDetail(companyReview), "done"),
      stage(
        "Adviser review",
        "Withdrawn before confirmation. No adviser decision is recorded.",
        "ended",
        true
      ),
      stage("Student confirmation", "Ended before confirmation.", "ended"),
    ];
  }

  return [
    submittedStage,
    stage(
      "Company verification",
      "Withdrawn before confirmation.",
      "ended",
      true
    ),
    stage("Adviser review", "Ended before confirmation.", "upcoming"),
    stage("Student confirmation", "Ended before confirmation.", "upcoming"),
  ];
};

const withdrawnProgress = (
  request: ExternalRequestDetailView,
  companyReview: string | null,
  previousStatus: string | null
) => {
  const submittedBeforeWithdraw =
    request.submittedAt !== null && previousStatus !== "draft";

  if (!submittedBeforeWithdraw) {
    return withdrawnBeforeSubmissionProgress();
  }

  const submittedStage = submittedStageFor(request);

  if (previousStatus === "approved") {
    return withdrawnAfterApprovalProgress(submittedStage, companyReview);
  }

  if (previousStatus === "needs_revision") {
    return withdrawnWhileRevisionProgress(submittedStage, companyReview);
  }

  if (previousStatus === "submitted" || previousStatus === "under_review") {
    return withdrawnDuringReviewProgress(submittedStage, companyReview);
  }

  return withdrawnResolvedProgress(submittedStage, companyReview);
};

export const progressFor = (request: ExternalRequestDetailView) => {
  const { status } = request;
  const companyReview = request.companyReviewStatus;
  const previousStatus = withdrawPreviousStatus(request);

  if (status === "draft") {
    return draftProgress();
  }

  if (status === "submitted" || status === "under_review") {
    return submittedProgress(request, companyReview);
  }

  if (status === "needs_revision") {
    return needsRevisionProgress(request, companyReview);
  }

  if (status === "approved") {
    return approvedProgress(request, companyReview);
  }

  if (status === "confirmed") {
    return confirmedProgress(request, companyReview);
  }

  if (status === "rejected") {
    return rejectedProgress(request, companyReview);
  }

  return withdrawnProgress(request, companyReview, previousStatus);
};

export const nextStepFor = (input: {
  status: string;
  companyReviewStatus: string | null;
}) => {
  if (input.status === "draft") {
    return {
      action: "Upload proof of acceptance and submit the request",
      actor: "You",
    };
  }

  if (input.status === "needs_revision") {
    return {
      action: "Correct the requested fields and resubmit",
      actor: "You",
    };
  }

  if (input.status === "approved") {
    return {
      action: "Acknowledge the approved terms and confirm placement",
      actor: "You",
    };
  }

  if (input.status === "rejected") {
    return {
      action: "No action. Start a new request if you are still eligible",
      actor: "No one",
    };
  }

  if (input.status === "withdrawn") {
    return {
      action: "No action. The request ended before confirmation",
      actor: "No one",
    };
  }

  if (input.status === "confirmed") {
    return {
      action: "Initial requirements and deployment clearance come next",
      actor: "School",
    };
  }

  if (input.companyReviewStatus === "pending") {
    return {
      action: "Verify the proposed company",
      actor: "Company Auditor",
    };
  }

  if (input.companyReviewStatus === "revision_requested") {
    return {
      action: "Review the company corrections requested by the Company Auditor",
      actor: "You",
    };
  }

  if (input.companyReviewStatus === "rejected") {
    return {
      action: "Company verification was rejected",
      actor: "Company Auditor",
    };
  }

  return {
    action: "Review suitability, supervision and acceptance evidence",
    actor: "Adviser",
  };
};

export const feedbackSectionLabels = {
  company: "Company",
  documents: "Documents and proof",
  general: "General feedback",
  internship: "Internship",
  supervisor: "Supervisor",
} satisfies Record<string, string>;

export const affectedSections = (request: ExternalRequestDetailView) => [
  ...new Set(request.feedback.flatMap((entry) => [...entry.sections])),
];

export const firstAffectedStep = (request: ExternalRequestDetailView) => {
  const sections = affectedSections(request);

  if (sections.includes("company")) {
    return 1;
  }

  if (sections.includes("internship")) {
    return 2;
  }

  if (sections.includes("supervisor")) {
    return 3;
  }

  if (sections.includes("documents")) {
    return 4;
  }

  return 1;
};

export const sectionHasFeedback = (
  request: ExternalRequestDetailView | null,
  section: string
) => {
  if (request === null || request.feedback.length === 0) {
    return false;
  }

  return request.feedback.some((entry) =>
    entry.sections.some(
      (entrySection) => entrySection === section || entrySection === "general"
    )
  );
};

const historyLabels = {
  "external.company.save": "Company details saved",
  "external.confirm": "Placement confirmed",
  "external.documents.save": "Evidence saved",
  "external.draft.create": "Draft created",
  "external.draft.discard": "Draft discarded",
  "external.internship.save": "Internship details saved",
  "external.proof.replace": "Proof of acceptance replaced",
  "external.submit": "Submitted for review",
  "external.supervisor.save": "Supervisor details saved",
  "external.withdraw": "Request withdrawn",
} satisfies Record<string, string>;

export const historyLabel = (action: string) =>
  labelFrom(historyLabels, action) ?? "Registration updated";

type HistoryMetadata = Record<string, HistoryMetadataValue> | null;

const evidenceLabel = (
  value: string | number | boolean | string[] | null | undefined
) =>
  evidenceTypeOptions.find((option) => option.value === value)?.label ?? null;

const versionLine = (prefix: string, label: string | null, version: string) =>
  `${prefix}${label === null ? version : `${label} · ${version}`}`;

const reasonLines = (reason: string | null) =>
  reason !== null && reason.trim().length > 0 ? [`Reason: ${reason}`] : [];

const draftEvidenceLines = (action: string, meta: HistoryMetadata) => {
  if (
    action !== "external.draft.create" &&
    action !== "external.documents.save"
  ) {
    return [];
  }

  if (meta === null) {
    return [];
  }

  const version = meta["evidenceVersion"];

  if (!isHistoryString(version)) {
    return [];
  }

  const label = evidenceLabel(meta["evidenceType"]);

  return [versionLine("Evidence: ", label, version)];
};

const submitHistoryLines = (action: string, meta: HistoryMetadata) => {
  if (action !== "external.submit" || meta === null) {
    return [];
  }

  const lines: string[] = [];
  const { resubmission } = meta;

  if (isHistoryBoolean(resubmission) && resubmission) {
    lines.push("Resubmitted after corrections");
  }

  const version = meta["evidenceVersion"];

  if (isHistoryString(version)) {
    lines.push(`Evidence version: ${version}`);
  }

  const status = meta["companyReviewStatus"];

  if (isHistoryString(status)) {
    lines.push(`Company review: ${companyReviewMeta(status).label}`);
  }

  return lines;
};

const proofReplaceLines = (action: string, meta: HistoryMetadata) => {
  if (action !== "external.proof.replace" || meta === null) {
    return [];
  }

  const lines: string[] = [];
  const previousVersion = meta["previousEvidenceVersion"];

  if (isHistoryString(previousVersion) && previousVersion !== "none") {
    const label = evidenceLabel(meta["previousEvidenceType"]);
    lines.push(versionLine("Previous version: ", label, previousVersion));
  }

  const version = meta["evidenceVersion"];

  if (isHistoryString(version)) {
    lines.push(`New version: ${version}`);
  }

  if (isHistoryString(meta["previousFileSlug"])) {
    lines.push(
      "Earlier versions stay in the file history and can be downloaded below"
    );
  }

  return lines;
};

const withdrawHistoryLines = (action: string, meta: HistoryMetadata) => {
  if (action !== "external.withdraw" || meta === null) {
    return [];
  }

  const { previousStatus } = meta;

  return isHistoryString(previousStatus)
    ? [`Withdrawn from: ${externalStatusMeta(previousStatus).label}`]
    : [];
};

const confirmHistoryLines = (action: string, meta: HistoryMetadata) => {
  if (action !== "external.confirm" || meta === null) {
    return [];
  }

  const lines: string[] = [];
  const closedApplications = meta["closedApplicationCount"];

  if (isHistoryNumber(closedApplications)) {
    lines.push(
      `Closed ${closedApplications} competing ${closedApplications === 1 ? "application" : "applications"}`
    );
  }

  const withdrawnOffers = meta["withdrawnOfferCount"];

  if (isHistoryNumber(withdrawnOffers)) {
    lines.push(
      `Withdrew ${withdrawnOffers} pending ${withdrawnOffers === 1 ? "offer" : "offers"}`
    );
  }

  const requiredHours = meta["requiredHoursSnapshot"];

  if (isHistoryNumber(requiredHours)) {
    lines.push(`Required hours: ${requiredHours}`);
  }

  return lines;
};

export const historyDetail = (entry: {
  readonly action: string;
  readonly metadata: HistoryMetadata;
  readonly reason: string | null;
}) => [
  ...reasonLines(entry.reason),
  ...draftEvidenceLines(entry.action, entry.metadata),
  ...submitHistoryLines(entry.action, entry.metadata),
  ...proofReplaceLines(entry.action, entry.metadata),
  ...withdrawHistoryLines(entry.action, entry.metadata),
  ...confirmHistoryLines(entry.action, entry.metadata),
];

export const companyModeLabel = (mode: string) =>
  mode === "verified" ? "Existing verified company" : "New company proposal";

export const companySourceLabel = (source: string) =>
  source === "student_submitted"
    ? "Proposed by a student"
    : "Registered by an employer";

export const companyStatusLabel = (status: string) => {
  const labels = {
    archived: "Archived",
    draft: "Draft",
    inactive: "Inactive",
    needs_revision: "Needs revision",
    pending_verification: "Pending verification",
    rejected: "Rejected",
    suspended: "Suspended",
    verified: "Verified",
  } satisfies Record<string, string>;

  return labelFrom(labels, status) ?? "Not set";
};

export const stepUrl = (
  step: number,
  requestSlug: string | null,
  extra?: Record<string, string>
) => {
  const params = new URLSearchParams();

  if (requestSlug !== null && requestSlug.length > 0) {
    params.set("request", requestSlug);
  }

  params.set("step", String(step));

  for (const [key, value] of Object.entries(extra ?? {})) {
    if (value.trim().length > 0) {
      params.set(key, value.trim());
    }
  }

  return `/student/external/new?${params.toString()}`;
};

export const searchUrl = (input: {
  company: string;
  query: string;
  requestSlug: string | null;
  step: number;
}) => {
  const params = new URLSearchParams();

  if (input.requestSlug !== null && input.requestSlug.length > 0) {
    params.set("request", input.requestSlug);
  }

  params.set("step", String(input.step));

  if (input.company.trim().length > 0) {
    params.set("company", input.company.trim());
  }

  if (input.query.trim().length > 0) {
    params.set("q", input.query.trim());
  }

  return `/student/external/new?${params.toString()}`;
};
