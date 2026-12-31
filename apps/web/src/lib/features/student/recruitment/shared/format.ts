import type { StatusTone } from "#lib/components/shared/types.ts";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  currency: "PHP",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
  style: "currency",
});

const futurePeriods: readonly (readonly [RegExp, string])[] = [
  [/\bper\s+day\b|\bdaily\b|\bper\s+duty\s+day\b/iu, "per day"],
  [/\bper\s+week\b|\bweekly\b/iu, "per week"],
  [/\bper\s+month\b|\bmonthly\b/iu, "per month"],
  [/\bper\s+hour\b|\bhourly\b/iu, "per hour"],
];

export const formatPesoFromCentavos = (centavos: number | null | undefined) => {
  if (
    centavos === null ||
    centavos === undefined ||
    !Number.isFinite(centavos)
  ) {
    return null;
  }

  return pesoFormatter.format(centavos / 100);
};

export const allowanceSummary = (
  centavos: number | null | undefined,
  text: string | null | undefined
) => {
  const amount = formatPesoFromCentavos(centavos);

  if (amount === null) {
    return { label: "Not stated", period: "Not stated" };
  }

  if (centavos === 0) {
    return { label: "Unpaid", period: "No allowance stated" };
  }

  const haystack = text ?? "";
  const period = futurePeriods.find(([pattern]) => pattern.test(haystack))?.[1];

  return {
    label: amount,
    period: period ?? "Pay period not stated",
  };
};

export const scheduleCategory = (schedule: string | null = "") => {
  const text = schedule ?? "";

  const times = [
    ...text.matchAll(/(?<hour>\d{1,2}):(?<minute>\d{2})\s*(?<marker>AM|PM)/giu),
  ].map((match) => {
    const hour = Number(match.groups?.["hour"] ?? 0);
    const minute = Number(match.groups?.["minute"] ?? 0);
    const marker = (match.groups?.["marker"] ?? "AM").toUpperCase();
    const normalizedHour = marker === "PM" ? (hour % 12) + 12 : hour % 12;

    return normalizedHour * 60 + minute;
  });

  if (times.length >= 2) {
    const start = times[0] ?? 0;
    const end = times.at(-1) ?? 0;
    const span = end - start;

    if (span > 0 && span <= 300) {
      return { id: "half_day" as const, label: "Half day" };
    }

    if (span > 300 && span <= 600) {
      return { id: "full_day" as const, label: "Full day" };
    }
  }

  if (/half[\s-]?day/iu.test(text)) {
    return { id: "half_day" as const, label: "Half day" };
  }

  if (/full[\s-]?day/iu.test(text)) {
    return { id: "full_day" as const, label: "Full day" };
  }

  return { id: "other" as const, label: "Other schedule" };
};

export const scheduleCategoryLabels = {
  full_day: "Full day",
  half_day: "Half day",
  other: "Other schedule",
} satisfies Record<string, string>;

const philippineFormatter = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  month: "short",
  timeZone: "Asia/Manila",
  year: "numeric",
});

export const formatPhilippineDateTime = (value: string | null | undefined) => {
  if (value === null || value === undefined || value.length === 0) {
    return "Not stated";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not stated";
  }

  return `${philippineFormatter.format(date)} PHT`;
};

const durationUnit = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;

export const philippineTimeRemaining = (
  deadline: string | null | undefined,
  nowMs: number
) => {
  if (deadline === null || deadline === undefined || deadline.length === 0) {
    return { expired: false, label: "No deadline stated" };
  }

  const target = new Date(deadline).getTime();

  if (Number.isNaN(target)) {
    return { expired: false, label: "No deadline stated" };
  }

  const diff = target - nowMs;

  if (diff <= 0) {
    return { expired: true, label: "Expired" };
  }

  const totalMinutes = Math.max(1, Math.floor(diff / 60_000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    const parts = [durationUnit(days, "day", "days")];

    if (hours > 0) {
      parts.push(durationUnit(hours, "hour", "hours"));
    }

    return { expired: false, label: `${parts.join(" ")} left` };
  }

  if (hours > 0) {
    const parts = [durationUnit(hours, "hour", "hours")];

    if (minutes > 0) {
      parts.push(durationUnit(minutes, "minute", "minutes"));
    }

    return { expired: false, label: `${parts.join(" ")} left` };
  }

  return {
    expired: false,
    label: `${durationUnit(minutes, "minute", "minutes")} left`,
  };
};

const statusLabels = {
  approved: "Approved",
  closed: "Closed",
  confirmed: "Confirmed",
  declined: "Declined",
  draft: "Draft",
  expired: "Expired",
  needs_revision: "Needs revision",
  offer_accepted: "Offer accepted",
  offer_declined: "Offer declined",
  offered: "Offer received",
  pending: "Pending",
  rejected: "Rejected",
  shortlisted: "Shortlisted",
  submitted: "Submitted",
  under_review: "Under review",
  withdrawn: "Withdrawn",
} satisfies Record<string, string>;

const statusTones = {
  approved: "success",
  closed: "neutral",
  confirmed: "success",
  declined: "neutral",
  draft: "neutral",
  expired: "warning",
  needs_revision: "attention",
  offer_accepted: "success",
  offer_declined: "attention",
  offered: "attention",
  pending: "attention",
  rejected: "danger",
  shortlisted: "active",
  submitted: "active",
  under_review: "active",
  withdrawn: "neutral",
} satisfies Record<string, StatusTone>;

const lookupStatusLabel = (labels: Record<string, string>, key: string) =>
  labels[key];

const lookupStatusTone = (tones: Record<string, StatusTone>, key: string) =>
  tones[key];

export const statusBadgeFor = (status: string | null = "") => {
  const key = status ?? "";
  const known = lookupStatusLabel(statusLabels, key);

  const label =
    known ??
    (key.length === 0
      ? "Unknown"
      : `${key.charAt(0).toUpperCase()}${key.slice(1).replaceAll("_", " ")}`);

  return {
    label,
    tone:
      lookupStatusTone(statusTones, key) ?? ("neutral" satisfies StatusTone),
  };
};

export const applicationStatusLabel = (status: string) =>
  statusBadgeFor(status).label;

export const statusLabelFor = (status: string) => statusBadgeFor(status).label;

export const nextActorForApplication = (
  status: string,
  offerStatus: string | null | undefined
) => {
  if (offerStatus === "open" || offerStatus === "pending") {
    return "You — respond to the offer";
  }

  if (status === "submitted" || status === "under_review") {
    return "Employer — review";
  }

  if (status === "shortlisted") {
    return "Employer — next step";
  }

  if (status === "offered") {
    return "You — respond to the offer";
  }

  if (status === "offer_accepted") {
    return "School — prepare clearance";
  }

  if (status === "rejected" || status === "withdrawn" || status === "closed") {
    return "No further action";
  }

  if (status === "expired" || status === "offer_declined") {
    return "Employer — another offer may follow";
  }

  return "No further action";
};

export const externalStatusLabel = (status: string) => {
  if (status === "submitted") {
    return "Submitted for review";
  }

  if (status === "under_review") {
    return "Under review";
  }

  return statusBadgeFor(status).label;
};

export const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  const first = words[0] ?? "";
  const second = words[1] ?? "";

  if (words.length === 0) {
    return "?";
  }

  if (words.length === 1) {
    return first.slice(0, 2).toUpperCase();
  }

  return `${first.slice(0, 1)}${second.slice(0, 1)}`.toUpperCase();
};
