import type { StatusTone } from "#lib/components/app/types.ts";

export const offerStatusLabels: Record<string, string> = {
	accepted: "Accepted",
	declined: "Declined",
	expired: "Expired",
	pending: "Waiting for your response",
	withdrawn: "Withdrawn"
};

const offerStatusTones: Record<string, StatusTone> = {
	accepted: "success",
	declined: "neutral",
	expired: "warning",
	pending: "attention",
	withdrawn: "neutral"
};

export const offerStatusLabel = (status: string) =>
	offerStatusLabels[status] ?? status.replaceAll("_", " ");

export const offerStatusTone = (status: string): StatusTone =>
	offerStatusTones[status] ?? "neutral";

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
