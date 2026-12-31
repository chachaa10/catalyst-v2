import type {
  StudentApplicationListItem,
  StudentApplicationStatus,
  StudentInterviewSummary,
} from "@catalyst-v2/core/applications";

import type { StatusTone } from "#lib/components/shared/types.ts";

import type { ApplicationTab } from "./types.ts";

export const applicationTabOptions: readonly {
  label: string;
  value: ApplicationTab;
}[] = [
  { label: "All submitted", value: "all" },
  { label: "Drafts", value: "drafts" },
  { label: "Active", value: "active" },
  { label: "Interviews", value: "interviews" },
  { label: "Offers", value: "offers" },
  { label: "History", value: "history" },
];

export const applicationStatusLabels: Record<StudentApplicationStatus, string> =
  {
    closed: "Closed",
    expired: "Offer expired",
    offer_accepted: "Offer accepted",
    offer_declined: "Offer declined",
    offered: "Offer received",
    rejected: "Rejected",
    shortlisted: "Shortlisted",
    submitted: "Submitted",
    under_review: "Under review",
    withdrawn: "Withdrawn",
  };

const statusTones: Record<StudentApplicationStatus, StatusTone> = {
  closed: "neutral",
  expired: "warning",
  offer_accepted: "success",
  offer_declined: "attention",
  offered: "attention",
  rejected: "danger",
  shortlisted: "active",
  submitted: "active",
  under_review: "active",
  withdrawn: "neutral",
};

const isApplicationStatus = (
  status: string
): status is StudentApplicationStatus =>
  Object.hasOwn(applicationStatusLabels, status);

export const applicationStatusLabel = (status: string) =>
  isApplicationStatus(status)
    ? applicationStatusLabels[status]
    : status.replaceAll("_", " ");

export const applicationStatusTone = (status: string) =>
  isApplicationStatus(status) ? statusTones[status] : "neutral";

export const applicationTabHref = (tab: ApplicationTab) =>
  tab === "all" ? "/student/applications" : `/student/applications?tab=${tab}`;

const activeStatuses: ReadonlySet<StudentApplicationStatus> = new Set([
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
]);

const historyStatuses: ReadonlySet<StudentApplicationStatus> = new Set([
  "offer_accepted",
  "rejected",
  "withdrawn",
  "closed",
]);

export const filterApplicationsByTab = (
  items: StudentApplicationListItem[],
  tab: ApplicationTab
) => {
  if (tab === "all" || tab === "drafts") {
    return tab === "all" ? items : [];
  }

  if (tab === "active") {
    return items.filter((item) => activeStatuses.has(item.status));
  }

  if (tab === "interviews") {
    return items.filter((item) => item.interview !== null);
  }

  if (tab === "offers") {
    return items.filter((item) => item.pendingOfferId !== null);
  }

  return items.filter((item) => historyStatuses.has(item.status));
};

export const interviewModeLabel = (mode: string | null | undefined) => {
  if (mode === "phone") {
    return "Phone";
  }

  if (mode === "video") {
    return "Video";
  }

  return "Onsite";
};

export const interviewStateLabel = (
  interview: StudentInterviewSummary | null
) => {
  if (interview === null) {
    return null;
  }

  if (interview.cancelled === true) {
    return "Cancelled";
  }

  if (interview.attendanceOutcome === "completed") {
    return "Completed";
  }

  if (interview.attendanceOutcome === "absent") {
    return "Absent";
  }

  const latestRequest = interview.rescheduleRequests.at(-1);

  if (latestRequest?.status === "alternative_proposed") {
    return "Alternative proposed";
  }

  if (interview.pendingReschedule) {
    return "Reschedule requested";
  }

  if (interview.confirmed) {
    return "Attendance confirmed";
  }

  return "Confirm attendance";
};

export const isApproachingInterview = (
  interview: StudentInterviewSummary | null,
  nowMs: number
) => {
  if (interview === null) {
    return false;
  }

  if (interview.cancelled === true) {
    return false;
  }

  const time = new Date(interview.scheduledAt).getTime();

  if (Number.isNaN(time)) {
    return false;
  }

  const diff = time - nowMs;

  return diff >= 0 && diff <= 72 * 60 * 60 * 1000;
};

export const offerStatusLabel = (status: string | null | undefined) => {
  if (status === "pending") {
    return "Waiting for your response";
  }

  if (status === "accepted") {
    return "Accepted";
  }

  if (status === "declined") {
    return "Declined";
  }

  if (status === "expired") {
    return "Expired";
  }

  if (status === "withdrawn") {
    return "Withdrawn";
  }

  return "No offer yet";
};

export const timelineKindLabel = (kind: string) => {
  if (kind === "submit" || kind === "reapply") {
    return "Submission";
  }

  if (
    kind === "interview" ||
    kind === "interview_confirm" ||
    kind === "interview_reschedule" ||
    kind === "interview_reschedule_decision" ||
    kind === "interview_attendance"
  ) {
    return "Interview";
  }

  if (kind === "offer") {
    return "Offer";
  }

  if (kind === "review") {
    return "Review";
  }

  if (kind === "withdraw") {
    return "Withdrawal";
  }

  if (kind === "closed") {
    return "Closed";
  }

  if (kind === "expire") {
    return "Expired";
  }

  return "Update";
};
