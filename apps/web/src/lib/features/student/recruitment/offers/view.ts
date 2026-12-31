import type { StatusTone } from "#lib/components/shared/types.ts";

export const offerStatusLabels = {
  accepted: "Accepted",
  declined: "Declined",
  expired: "Expired",
  pending: "Waiting for your response",
  withdrawn: "Withdrawn",
} satisfies Record<string, string>;

const offerStatusTones = {
  accepted: "success",
  declined: "neutral",
  expired: "warning",
  pending: "attention",
  withdrawn: "neutral",
} satisfies Record<string, StatusTone>;

const lookupStatusValue = <T>(entries: Record<string, T>, status: string) =>
  entries[status];

export const offerStatusLabel = (status: string) =>
  lookupStatusValue(offerStatusLabels, status) ?? status.replaceAll("_", " ");

export const offerStatusTone = (status: string) =>
  lookupStatusValue(offerStatusTones, status) ?? "neutral";

export const compareOffersHref = (offerIds: string[]) =>
  offerIds.length === 0
    ? "/student/offers/compare"
    : `/student/offers/compare?offers=${encodeURIComponent(offerIds.join(","))}`;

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

export const offerPayLabel = (
  allowance: { label: string; period: string },
  centavos: number | null
) => {
  if (centavos === null) {
    return "Allowance not stated";
  }

  if (centavos === 0) {
    return "Unpaid";
  }

  return `${allowance.label} · ${allowance.period}`;
};
