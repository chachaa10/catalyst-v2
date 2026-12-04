import type { StatusTone } from "#lib/components/app/types.js";

import type {
  ApplicationStatus,
  ClearanceState,
  CompanyStatus,
  MembershipStatus,
  NarrativeStatus,
  OfferStatus,
  PlacementStatus,
  PostingStatus,
  ReviewRequestStatus,
  WarStatus,
} from "./views.js";

export const formatDuration = (minutes: number | null | undefined) => {
  if (minutes === null || minutes === undefined) {
    return "Not recorded";
  }

  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;

  if (hours === 0) {
    return `${rest} min`;
  }

  if (rest === 0) {
    return `${hours} h`;
  }

  return `${hours} h ${rest} min`;
};

export const formatHoursTarget = (minutes: number | null) =>
  minutes === null ? "Not confirmed" : formatDuration(minutes);

export const toMinutes = (hours: string, minutes: string) => {
  const h = Math.trunc(Number(hours));
  const m = Math.trunc(Number(minutes));
  const safeHours = Number.isFinite(h) && h > 0 ? h : 0;
  const safeMinutes = Number.isFinite(m) && m > 0 ? m : 0;

  return safeHours * 60 + safeMinutes;
};

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const isDateOnly = (value: string) => /^\d{4}-\d{2}-\d{2}/u.test(value);

export const formatDate = (value: string | null | undefined) => {
  if (value === null || value === undefined || value.length === 0) {
    return "Not recorded";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not recorded";
  }

  if (isDateOnly(value)) {
    const [year, month, day] = value.slice(0, 10).split("-").map(Number);

    return dateFormat.format(new Date(Date.UTC(year, month - 1, day)));
  }

  return dateFormat.format(date);
};

export const formatDateRange = (start: string, end: string) =>
  `${formatDate(start)} to ${formatDate(end)}`;

export const formatCount = (
  count: number,
  singular: string,
  plural = `${singular}s`
) => `${count} ${count === 1 ? singular : plural}`;

interface StatusLabels {
  readonly [status: string]: string;
}

const labels: StatusLabels = {
  accepted: "Accepted",
  active: "Active",
  approved: "Approved",
  cleared: "Cleared to start",
  closed: "Closed",
  closed_unapproved: "Closed",
  completed: "Complete",
  declined: "Declined",
  draft: "Draft",
  ended: "Ended",
  expired: "Expired",
  hours_recorded: "Hours recorded",
  in_review: "In review",
  interview: "Interview",
  needs_review: "Waiting for the adviser",
  none: "Not started",
  offered: "Offer sent",
  open: "Open",
  pending: "Pending",
  published: "Published",
  rejected: "Rejected",
  returned: "Returned for correction",
  revoked: "Revoked",
  shortlisted: "Shortlisted",
  submitted: "Submitted",
  suspended: "Suspended",
  under_review: "Under review",
  unverified: "Not verified",
  verified: "Verified",
  withdrawn: "Withdrawn",
};

export const statusLabel = (status: string) =>
  labels[status] ?? status.replaceAll("_", " ");

export const warTone: Record<WarStatus, StatusTone> = {
  draft: "neutral",
  hours_recorded: "success",
  in_review: "warning",
  none: "neutral",
  returned: "danger",
};

export const narrativeTone: Record<NarrativeStatus, StatusTone> = {
  accepted: "success",
  in_review: "warning",
  none: "neutral",
  returned: "danger",
};

export const clearanceTone: Record<ClearanceState, StatusTone> = {
  cleared: "success",
  needs_review: "warning",
  none: "neutral",
  returned: "danger",
};

export const placementTone: Record<PlacementStatus, StatusTone> = {
  active: "success",
  completed: "success",
  ended: "neutral",
};

export const applicationTone: Record<ApplicationStatus, StatusTone> = {
  accepted: "success",
  interview: "active",
  offered: "active",
  rejected: "danger",
  shortlisted: "active",
  submitted: "warning",
  under_review: "active",
  withdrawn: "neutral",
};

export const offerTone: Record<OfferStatus, StatusTone> = {
  accepted: "success",
  declined: "neutral",
  expired: "neutral",
  open: "warning",
  withdrawn: "neutral",
};

export const postingTone: Record<PostingStatus, StatusTone> = {
  closed: "neutral",
  draft: "warning",
  published: "success",
};

export const companyTone: Record<CompanyStatus, StatusTone> = {
  pending: "warning",
  rejected: "danger",
  returned: "attention",
  suspended: "danger",
  unverified: "neutral",
  verified: "success",
};

export const membershipTone: Record<MembershipStatus, StatusTone> = {
  active: "success",
  none: "neutral",
  pending: "warning",
  revoked: "danger",
};

export const reviewTone: Record<ReviewRequestStatus, StatusTone> = {
  approved: "success",
  draft: "neutral",
  in_review: "warning",
  rejected: "danger",
  returned: "attention",
};

const isReviewRequestStatus = (value: string): value is ReviewRequestStatus =>
  value === "approved" ||
  value === "draft" ||
  value === "in_review" ||
  value === "rejected" ||
  value === "returned";

export const checkStateLabel = (state: string) =>
  state === "missing" ? "No submission yet" : statusLabel(state);

export const checkStateTone = (state: string) => {
  if (state === "missing") {
    return "neutral";
  }

  return isReviewRequestStatus(state) ? reviewTone[state] : "neutral";
};

export const weekLabel = (weekNumber: number, weekStart: string) =>
  `Week ${weekNumber} · ${formatDate(weekStart)}`;
