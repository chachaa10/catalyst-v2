import type { Actor } from "@catalyst-v2/core/identity";
import { correctionRequestFormSchema, createAccountCorrection, createPlacementRequest, listOwnRequests, placementRequestFormSchema, readNewRequestOptions, readRequestDetail, withdrawRequest } from '@catalyst-v2/core/requests';
import type { NewRequestOptions, RequestDetail, RequestListRead } from '@catalyst-v2/core/requests';
import { Schema } from "effect";

import { diagnose } from "#lib/server/error-message.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import { formBoolean, formText, requestFailure } from './requests/form.server.ts';
import type { RequestWriteOutcome } from './requests/form.server.ts';

export type RequestsListReadResult =
	| { kind: "error"; message: string }
	| { kind: "ready"; value: RequestListRead };

export type NewRequestReadResult =
	| { kind: "error"; message: string }
	| { kind: "ready"; value: NewRequestOptions };

export type RequestDetailReadResult =
	| { kind: "error"; message: string }
	| { kind: "notFound" }
	| { kind: "ready"; value: RequestDetail }
	| { kind: "redirect"; href: string };

export interface PlacementRequestCreatedData {
	adviserName: string | null;
	companyName: string;
	office: string;
	slug: string;
	typeLabel: string;
}

export interface CorrectionRequestCreatedData {
	fieldLabels: string[];
	slug: string;
}

export interface WithdrawRequestResultData {
	requestKind: "account_correction" | "placement_change";
	slug: string;
	subjectLabel: string;
}

const placementLabels = {
	acknowledgment: "confirmation",
	category: "reason category",
	effectiveDate: "requested effective date",
	reason: "explanation",
	replacementReadiness: "replacement readiness",
	requestType: "request type",
};

const correctionLabels = {
	birthday: "birthday",
	email: "email address",
	extensionName: "extension name",
	gender: "gender",
	givenName: "given name",
	middleName: "middle name",
	reason: "reason",
	studentId: "student ID",
	surname: "surname",
};

export const readRequestsListPage = async (input: {
	actor: Actor;
	kind: string | null;
	status: string | null;
}): Promise<RequestsListReadResult> => {
	const result = await runServerEffect(
		listOwnRequests({
			actor: input.actor,
			kind: input.kind,
			status: input.status,
		})
	);

	if (!result.ok) {
		return { kind: "error", message: diagnose(result.error).message };
	}

	return { kind: "ready", value: result.value };
};

export const readNewRequestPage = async (input: {
	actor: Actor;
}): Promise<NewRequestReadResult> => {
	const result = await runServerEffect(
		readNewRequestOptions({ actor: input.actor })
	);

	if (!result.ok) {
		return { kind: "error", message: diagnose(result.error).message };
	}

	return { kind: "ready", value: result.value };
};

export const readRequestDetailPage = async (input: {
	actor: Actor;
	slug: string;
}): Promise<RequestDetailReadResult> => {
	const result = await runServerEffect(
		readRequestDetail({ actor: input.actor, slug: input.slug })
	);

	if (!result.ok) {
		const failure = diagnose(result.error);

		if (failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN") {
			return { kind: "notFound" };
		}

		return { kind: "error", message: failure.message };
	}

	const resolution = result.value;

	if (resolution.kind === "privacy") {
		return { kind: "redirect", href: "/student/data-requests" };
	}

	if (resolution.kind === "concern") {
		return {
			href: `/student/concerns/${encodeURIComponent(resolution.slug)}`,
			kind: "redirect",
		};
	}

	return { kind: "ready", value: resolution.value };
};

export const createPlacementRequestFromForm = async (input: {
	actor: Actor;
	formData: FormData;
}): Promise<RequestWriteOutcome<PlacementRequestCreatedData>> => {
	const raw = {
		acknowledgment: formBoolean(input.formData, "acknowledgment"),
		category: formText(input.formData, "category"),
		effectiveDate: formText(input.formData, "effectiveDate"),
		reason: formText(input.formData, "reason"),
		replacementReadiness: formText(input.formData, "replacementReadiness"),
		requestType: formText(input.formData, "requestType"),
	};

	const values: Record<string, string | boolean> = { ...raw };

	const decoded = await runServerEffect(
		Schema.decodeUnknownEffect(placementRequestFormSchema, { errors: "all" })(
			raw
		)
	);

	if (!decoded.ok) {
		return requestFailure(decoded.error, "placement", placementLabels, values);
	}

	const result = await runServerEffect(
		createPlacementRequest({ actor: input.actor, draft: decoded.value })
	);

	if (!result.ok) {
		return requestFailure(result.error, "placement", placementLabels, values);
	}

	const created = result.value;

	return {
		ok: true,
		value: {
			adviserName: created.adviserName,
			companyName: created.companyName,
			office:
				created.adviserName === null
					? "the OJT office"
					: `Adviser ${created.adviserName}`,
			slug: created.slug,
			typeLabel: created.typeLabel,
		},
	};
};

export const createCorrectionRequestFromForm = async (input: {
	actor: Actor;
	formData: FormData;
}): Promise<RequestWriteOutcome<CorrectionRequestCreatedData>> => {
	const raw = {
		birthday: formText(input.formData, "birthday"),
		email: formText(input.formData, "email"),
		extensionName: formText(input.formData, "extensionName"),
		gender: formText(input.formData, "gender"),
		givenName: formText(input.formData, "givenName"),
		middleName: formText(input.formData, "middleName"),
		reason: formText(input.formData, "reason"),
		studentId: formText(input.formData, "studentId"),
		surname: formText(input.formData, "surname"),
	};

	const values: Record<string, string | boolean> = { ...raw };

	const decoded = await runServerEffect(
		Schema.decodeUnknownEffect(correctionRequestFormSchema, { errors: "all" })(
			raw
		)
	);

	if (!decoded.ok) {
		return requestFailure(decoded.error, "correction", correctionLabels, values);
	}

	const result = await runServerEffect(
		createAccountCorrection({ actor: input.actor, draft: decoded.value })
	);

	if (!result.ok) {
		return requestFailure(result.error, "correction", correctionLabels, values);
	}

	return {
		ok: true,
		value: {
			fieldLabels: result.value.fieldLabels,
			slug: result.value.slug,
		},
	};
};

export const withdrawRequestFromForm = async (input: {
	actor: Actor;
	slug: string;
}): Promise<RequestWriteOutcome<WithdrawRequestResultData>> => {
	const result = await runServerEffect(
		withdrawRequest({ actor: input.actor, slug: input.slug })
	);

	if (!result.ok) {
		return requestFailure(result.error, "withdraw");
	}

	return {
		ok: true,
		value: {
			requestKind: result.value.requestKind,
			slug: result.value.slug,
			subjectLabel: result.value.subjectLabel,
		},
	};
};
