import type { StatusTone } from "#lib/components/app/types.ts";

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
