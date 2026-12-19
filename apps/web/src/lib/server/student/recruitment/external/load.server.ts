import { error, redirect } from "@sveltejs/kit";

import type {
	ExternalDashboardView,
	ExternalRequestDetailView,
	VerifiedCompanyOption,
} from "@catalyst-v2/core/placements";

import { diagnose } from "#lib/server/error-message.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import { externalRegistrationService } from "./service.server.ts";

export interface ExternalListErrorData {
	readonly kind: "error";
	readonly message: string;
}

export interface ExternalListReadyData extends ExternalDashboardView {
	readonly kind: "ready";
}

export type ExternalListPageData =
	| ExternalListErrorData
	| ExternalListReadyData;

export interface ExternalDetailErrorData {
	readonly kind: "error";
	readonly message: string;
}

export interface ExternalDetailReadyData {
	readonly kind: "ready";
	readonly request: ExternalRequestDetailView;
}

export type ExternalDetailPageData =
	| ExternalDetailErrorData
	| ExternalDetailReadyData;

export interface ExternalNewStepData {
	readonly kind: "ready";
	readonly ownerKey: string;
	readonly query: string;
	readonly request: ExternalRequestDetailView | null;
	readonly searchResults: readonly VerifiedCompanyOption[];
	readonly step: number;
	readonly verifiedCompany: VerifiedCompanyOption | null;
}

export interface ExternalNewBlockedData {
	readonly kind: "blocked";
	readonly placement: {
		readonly companyName: string;
		readonly status: string;
	};
	readonly query: string;
	readonly request: ExternalRequestDetailView | null;
	readonly searchResults: readonly [];
	readonly step: number;
	readonly verifiedCompany: null;
}

export interface ExternalNewErrorData {
	readonly kind: "error";
	readonly message: string;
	readonly query: string;
	readonly request: null;
	readonly searchResults: readonly [];
	readonly step: number;
	readonly verifiedCompany: null;
}

export type ExternalNewPageData =
	| ExternalNewBlockedData
	| ExternalNewErrorData
	| ExternalNewStepData;

const parseStep = (value: string | null) => {
	if (value === null) {
		return 1;
	}

	const parsed = Number(value);

	return Number.isInteger(parsed) && parsed >= 1 && parsed <= 5 ? parsed : 1;
};

export const loadExternalList = async (
	locals: App.Locals
): Promise<ExternalListPageData> => {
	const actor = await requireStudent(locals);
	const result = await runServerEffect(
		externalRegistrationService.listDashboard({ actor })
	);

	if (!result.ok) {
		return { kind: "error", message: diagnose(result.error).message };
	}

	return { kind: "ready", ...result.value };
};

export const loadExternalDetail = async (
	requestId: string,
	locals: App.Locals
): Promise<ExternalDetailPageData> => {
	const actor = await requireStudent(locals);
	const result = await runServerEffect(
		externalRegistrationService.getDetail({ actor, requestId })
	);

	if (!result.ok) {
		const failure = diagnose(result.error);

		if (failure.code === "NOT_FOUND") {
			error(404, "Registration request not found.");
		}

		return { kind: "error", message: failure.message };
	}

	return { kind: "ready", request: result.value };
};

export const loadExternalNew = async (
	url: URL,
	locals: App.Locals
): Promise<ExternalNewPageData> => {
	const actor = await requireStudent(locals);
	const step = parseStep(url.searchParams.get("step"));
	const requestId = url.searchParams.get("request")?.trim() ?? "";
	const query = (url.searchParams.get("q") ?? "").trim().slice(0, 160);
	const companySlug = (url.searchParams.get("company") ?? "").trim();

	const dashboardResult = await runServerEffect(
		externalRegistrationService.listDashboard({ actor })
	);

	if (!dashboardResult.ok) {
		return {
			kind: "error",
			message: diagnose(dashboardResult.error).message,
			query,
			request: null,
			searchResults: [],
			step,
			verifiedCompany: null,
		};
	}

	const dashboard = dashboardResult.value;
	let request: ExternalRequestDetailView | null = null;

	if (requestId.length > 0) {
		const detailResult = await runServerEffect(
			externalRegistrationService.getDetail({ actor, requestId })
		);

		if (!detailResult.ok) {
			const failure = diagnose(detailResult.error);

			if (failure.code === "NOT_FOUND") {
				error(404, "Registration request not found.");
			}

			return {
				kind: "error",
				message: failure.message,
				query,
				request: null,
				searchResults: [],
				step,
				verifiedCompany: null,
			};
		}

		request = detailResult.value;

		if (request.status !== "draft" && request.status !== "needs_revision") {
			redirect(303, `/student/external/${request.slug}`);
		}
	} else if (dashboard.ongoingRequest !== null) {
		redirect(303, `/student/external/${dashboard.ongoingRequest.slug}`);
	}

	if (dashboard.ongoingPlacement !== null) {
		return {
			kind: "blocked",
			placement: dashboard.ongoingPlacement,
			query,
			request,
			searchResults: [],
			step,
			verifiedCompany: null,
		};
	}

	let searchResults: VerifiedCompanyOption[] = [];

	if (query.length > 0) {
		const searchResult = await runServerEffect(
			externalRegistrationService.searchVerifiedCompanies({ actor, query })
		);

		if (!searchResult.ok) {
			return {
				kind: "error",
				message: diagnose(searchResult.error).message,
				query,
				request: null,
				searchResults: [],
				step,
				verifiedCompany: null,
			};
		}

		searchResults = [...searchResult.value];
	}

	let verifiedCompany: VerifiedCompanyOption | null =
		request?.verifiedCompany ?? null;

	if (companySlug.length > 0) {
		const companyResult = await runServerEffect(
			externalRegistrationService.getVerifiedCompany({
				actor,
				companyId: companySlug,
			})
		);

		if (!companyResult.ok) {
			return {
				kind: "error",
				message: diagnose(companyResult.error).message,
				query,
				request: null,
				searchResults: [],
				step,
				verifiedCompany: null,
			};
		}

		verifiedCompany = companyResult.value;
	}

	return {
		kind: "ready",
		ownerKey: dashboard.ownerKey,
		query,
		request,
		searchResults,
		step,
		verifiedCompany,
	};
};
