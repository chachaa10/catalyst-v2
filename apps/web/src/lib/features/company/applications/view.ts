import type {
  ApplicationOutcome,
  ApplicationStatus,
} from "@catalyst-v2/core/applications";

import type { StatusTone } from "#lib/components/app/types.ts";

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
