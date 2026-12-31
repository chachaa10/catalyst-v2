import type {
  ApplicationRow,
  ApplicationOutcome,
  ApplicationStatus,
} from "@catalyst-v2/core/applications";

import type { StatusTone } from "#lib/components/shared/types.ts";

import type { ApplicationDetailPageData } from "./types.ts";

export const outcomeLabels: Record<ApplicationOutcome, string> = {
  closed: "Closed",
  expired: "Offer expired",
  offer_accepted: "Offer accepted",
  offer_declined: "Offer declined",
  offered: "Offer sent",
  rejected: "Rejected",
  shortlisted: "Shortlisted",
  submitted: "Unread",
  under_review: "Under review",
  withdrawn: "Withdrawn",
};

const outcomeTones: Record<ApplicationOutcome, StatusTone> = {
  closed: "neutral",
  expired: "warning",
  offer_accepted: "success",
  offer_declined: "attention",
  offered: "attention",
  rejected: "danger",
  shortlisted: "active",
  submitted: "warning",
  under_review: "active",
  withdrawn: "neutral",
};

const outcomeKeys: readonly ApplicationOutcome[] = [
  "closed",
  "expired",
  "offer_accepted",
  "offer_declined",
  "offered",
  "rejected",
  "shortlisted",
  "submitted",
  "under_review",
  "withdrawn",
];

const isOutcome = (outcome: string): outcome is ApplicationOutcome =>
  outcomeKeys.some((candidate) => candidate === outcome);

export const outcomeLabel = (outcome: string) =>
  isOutcome(outcome) ? outcomeLabels[outcome] : outcome.replaceAll("_", " ");

export const outcomeTone = (outcome: string) => {
  if (!isOutcome(outcome)) {
    return "neutral" satisfies StatusTone;
  }

  return outcomeTones[outcome];
};

const statusLabels: Record<ApplicationStatus, string> = {
  accepted: "Offer accepted",
  expired: "Offer expired",
  interview: "Interview",
  offered: "Offer sent",
  rejected: "Rejected",
  shortlisted: "Shortlisted",
  submitted: "Submitted",
  under_review: "Under review",
  withdrawn: "Withdrawn",
};

export const statusLabel = (status: ApplicationStatus) => statusLabels[status];

export const canStartReview = (application: {
  outcome: ApplicationOutcome;
  status: ApplicationStatus;
}) => application.status === "submitted" || application.outcome === "submitted";

export const canShortlist = (application: {
  outcome: ApplicationOutcome;
  status: ApplicationStatus;
}) =>
  application.status === "submitted" || application.status === "under_review";

export const canReject = (application: {
  outcome: ApplicationOutcome;
  status: ApplicationStatus;
}) =>
  !["accepted", "rejected", "withdrawn"].includes(application.status) &&
  !["offer_accepted", "rejected", "withdrawn", "closed"].includes(
    application.outcome
  );

export const openIntake = (
  posting: {
    status: string;
    takedownStatus: string | null;
    intakeCutoff?: string | undefined;
  } | null
) => {
  if (posting === null) {
    return false;
  }

  if (posting.status !== "published") {
    return false;
  }

  if (posting.takedownStatus !== null && posting.takedownStatus !== "cleared") {
    return false;
  }

  if (posting.intakeCutoff !== undefined) {
    return Date.parse(posting.intakeCutoff) > Date.now();
  }

  return true;
};

export const resultReasonLabel = (reason: string | null) =>
  reason === null || reason.length === 0 ? "Not eligible" : reason;

const offerStatusLabels = new Map<string, string>([
  ["accepted", "Accepted"],
  ["declined", "Declined"],
  ["expired", "Expired"],
  ["pending", "Pending response"],
  ["withdrawn", "Withdrawn"],
]);

const offerStatusTones = new Map<string, StatusTone>([
  ["accepted", "success"],
  ["declined", "neutral"],
  ["expired", "warning"],
  ["pending", "attention"],
  ["withdrawn", "neutral"],
]);

export const offerStatusLabel = (status: string) =>
  offerStatusLabels.get(status) ?? status.replaceAll("_", " ");

export const offerStatusTone = (status: string) =>
  offerStatusTones.get(status) ?? "neutral";

export const manilaDateTimeInputValue = (value: string | null | undefined) => {
  if (value === null || value === undefined || value.length === 0) {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Manila",
    year: "numeric",
  }).formatToParts(date);

  const part = (type: string) =>
    parts.find((entry) => entry.type === type)?.value ?? "00";

  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
};

export const roundStatusLabel = (
  round: NonNullable<ApplicationDetailPageData["application"]["interview"]>
) => {
  if (round.cancelled === true) {
    return "Cancelled";
  }

  if (round.attendanceOutcome === "completed") {
    return "Completed";
  }

  if (round.attendanceOutcome === "absent") {
    return "Absent";
  }

  const latest = round.rescheduleRequests.at(-1);

  if (latest?.status === "alternative_proposed") {
    return "Alternative proposed";
  }

  if (latest?.status === "pending") {
    return "Reschedule requested";
  }

  if (round.confirmed) {
    return "RSVP confirmed";
  }

  return "Scheduled";
};

export const roundStatusTone = (
  round: NonNullable<ApplicationDetailPageData["application"]["interview"]>
) => {
  if (round.cancelled === true) {
    return "neutral" as const;
  }

  if (round.attendanceOutcome === "completed") {
    return "success" as const;
  }

  if (round.attendanceOutcome === "absent") {
    return "warning" as const;
  }

  if (
    round.rescheduleRequests.some((request) => request.status === "pending")
  ) {
    return "attention" as const;
  }

  if (round.confirmed) {
    return "success" as const;
  }

  return "active" as const;
};

export const sortedAttempts = (
  application: ApplicationDetailPageData["application"]
) =>
  application.previousAttempts.toSorted(
    (left, right) => right.attemptNumber - left.attemptNumber
  );

export const selectable = (item: ApplicationRow) =>
  !["rejected", "withdrawn", "closed", "offer_accepted"].includes(item.outcome);
