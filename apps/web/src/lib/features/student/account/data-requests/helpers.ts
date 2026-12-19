import type { DataRequestStatus, DataRequestType } from "@catalyst-v2/core/reporting";

import type { StatusTone } from "#lib/components/app/types.ts";

export const dataRequestTypeOptions = [
	{ label: "Access", value: "access" },
	{ label: "Correction", value: "correction" },
	{ label: "Objection", value: "objection" },
	{ label: "Erasure or blocking", value: "deletion" },
	{ label: "Portability", value: "portability" },
	{ label: "Consent withdrawal", value: "complaint" },
] as const;

const typeLabels: Record<DataRequestType, string> = {
	access: "Access",
	blocking: "Erasure or blocking",
	complaint: "Consent withdrawal",
	correction: "Correction",
	deletion: "Erasure or blocking",
	objection: "Objection",
	portability: "Portability",
};

export const dataRequestTypeLabel = (type: DataRequestType) =>
	typeLabels[type] ?? "Data request";

export const dataRequestStatusLabel = (status: DataRequestStatus) => {
	if (status === "submitted") {
		return "Pending";
	}

	if (status === "approved") {
		return "Approved";
	}

	return "Rejected";
};

export const dataRequestStatusTone = (status: DataRequestStatus): StatusTone => {
	if (status === "approved") {
		return "success";
	}

	if (status === "rejected") {
		return "danger";
	}

	return "attention";
};
