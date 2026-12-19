import type { StatusTone } from "#lib/components/app/types.ts";
import { formatStudentDateTime } from "#lib/features/student/format.ts";

import type { ExternalRequestDetailView } from "./types.ts";

export const evidenceTypeOptions = [
	{ label: "Acceptance letter", value: "acceptance_letter" },
	{ label: "Job offer", value: "job_offer" },
	{ label: "Memorandum of Agreement", value: "moa" },
	{ label: "Other acceptance evidence", value: "other" },
] as const;

export const steps = [
	{ label: "Company", number: 1 },
	{ label: "Internship", number: 2 },
	{ label: "Supervisor", number: 3 },
	{ label: "Documents and proof", number: 4 },
	{ label: "Review and submit", number: 5 },
] as const;

export interface StatusMeta {
	readonly label: string;
	readonly tone: StatusTone;
}

const statusMetaMap: Record<string, StatusMeta> = {
	approved: { label: "Approved", tone: "success" },
	confirmed: { label: "Confirmed", tone: "success" },
	draft: { label: "Draft", tone: "neutral" },
	needs_revision: { label: "Needs revision", tone: "attention" },
	rejected: { label: "Rejected", tone: "danger" },
	submitted: { label: "Submitted for review", tone: "active" },
	under_review: { label: "Under review", tone: "active" },
	withdrawn: { label: "Withdrawn", tone: "neutral" },
};

export const externalStatusMeta = (status: string): StatusMeta =>
	statusMetaMap[status] ?? { label: "Not set", tone: "neutral" };

const companyReviewMetaMap: Record<string, StatusMeta> = {
	approved: { label: "Company verified", tone: "success" },
	not_required: { label: "Existing verification accepted", tone: "success" },
	pending: { label: "Pending company verification", tone: "attention" },
	rejected: { label: "Company verification rejected", tone: "danger" },
	revision_requested: {
		label: "Company details need correction",
		tone: "attention",
	},
};

export const companyReviewMeta = (
	status: string | null
): StatusMeta =>
	status === null
		? { label: "Company review not started", tone: "neutral" }
		: (companyReviewMetaMap[status] ?? {
				label: "Company review not set",
				tone: "neutral",
			});

export const withdrawPreviousStatus = (
	request: ExternalRequestDetailView
): string | null => {
	const entry = request.history.find(
		(item) => item.action === "external.withdraw"
	);
	const value = entry?.metadata?.previousStatus;

	return typeof value === "string" ? value : null;
};

export const adviserReviewMeta = (
	status: string,
	companyReviewStatus: string | null,
	previousStatus: string | null = null
): StatusMeta => {
	if (status === "draft") {
		return { label: "Not submitted yet", tone: "neutral" };
	}

	if (status === "withdrawn") {
		if (previousStatus === "draft") {
			return { label: "Withdrawn before submission", tone: "neutral" };
		}

		if (previousStatus === "approved") {
			return { label: "Withdrawn after adviser approval", tone: "neutral" };
		}

		if (previousStatus === "needs_revision") {
			return {
				label: "Withdrawn while corrections were requested",
				tone: "neutral",
			};
		}

		if (
			previousStatus === "submitted" ||
			previousStatus === "under_review"
		) {
			if (
				companyReviewStatus === "pending" ||
				companyReviewStatus === "revision_requested" ||
				companyReviewStatus === null
			) {
				return { label: "Withdrawn before adviser review", tone: "neutral" };
			}

			return { label: "Withdrawn during adviser review", tone: "neutral" };
		}

		return { label: "Withdrawn before confirmation", tone: "neutral" };
	}

	if (status === "confirmed") {
		return { label: "Adviser review completed", tone: "success" };
	}

	if (status === "approved") {
		return { label: "Adviser approved", tone: "success" };
	}

	if (status === "rejected") {
		if (companyReviewStatus === "rejected") {
			return { label: "Adviser review not reached", tone: "neutral" };
		}

		return { label: "Adviser rejected", tone: "danger" };
	}

	if (status === "needs_revision") {
		return { label: "Adviser requested changes", tone: "attention" };
	}

	if (
		status === "submitted" &&
		(companyReviewStatus === "pending" ||
			companyReviewStatus === "revision_requested")
	) {
		return { label: "Waiting for company verification", tone: "neutral" };
	}

	if (
		companyReviewStatus === "rejected" ||
		companyReviewStatus === "revision_requested"
	) {
		return { label: "Company review needs attention", tone: "attention" };
	}

	return { label: "Waiting for adviser review", tone: "active" };
};

export interface ProgressStage {
	readonly current: boolean;
	readonly detail: string;
	readonly label: string;
	readonly state: "attention" | "current" | "done" | "ended" | "upcoming";
}

const submittedStageDetail = (request: ExternalRequestDetailView) =>
	request.submittedAt
		? `Submitted ${formatStudentDateTime(request.submittedAt)}`
		: "Submitted for review";

const companyDoneDetail = (companyReviewStatus: string | null) =>
	companyReviewStatus === "not_required"
		? "Existing verification accepted."
		: "Company verification approved.";

const adviserDoneDetail =
	"Adviser approved suitability, supervision and acceptance evidence.";
const companyUpcomingDetail = "Starts after you submit the request.";
const adviserUpcomingDetail = "Starts after company verification.";
const confirmationUpcomingDetail =
	"Starts after adviser approval and your acknowledgment.";

const stage = (
	label: string,
	detail: string,
	state: ProgressStage["state"],
	current = false
): ProgressStage => ({ current, detail, label, state });

export const progressFor = (
	request: ExternalRequestDetailView
): readonly ProgressStage[] => {
	const status = request.status;
	const companyReview = request.companyReviewStatus;
	const companyVerified =
		companyReview === "approved" || companyReview === "not_required";
	const previousStatus = withdrawPreviousStatus(request);

	if (status === "draft") {
		return [
			stage(
				"Registration submitted",
				"Draft. Upload proof and submit when ready.",
				"current",
				true
			),
			stage("Company verification", companyUpcomingDetail, "upcoming"),
			stage("Adviser review", adviserUpcomingDetail, "upcoming"),
			stage(
				"Student confirmation",
				confirmationUpcomingDetail,
				"upcoming"
			),
		];
	}

	if (status === "submitted" || status === "under_review") {
		const submittedStage = stage(
			"Registration submitted",
			submittedStageDetail(request),
			"done"
		);

		if (companyVerified) {
			return [
				submittedStage,
				stage(
					"Company verification",
					companyDoneDetail(companyReview),
					"done"
				),
				stage(
					"Adviser review",
					"Adviser reviews suitability, supervision and acceptance evidence.",
					"current",
					true
				),
				stage(
					"Student confirmation",
					confirmationUpcomingDetail,
					"upcoming"
				),
			];
		}

		if (companyReview === "rejected") {
			return [
				submittedStage,
				stage(
					"Company verification",
					"Company verification was rejected.",
					"attention",
					true
				),
				stage(
					"Adviser review",
					"Not reached because company verification was rejected.",
					"upcoming"
				),
				stage(
					"Student confirmation",
					"Ended before confirmation.",
					"upcoming"
				),
			];
		}

		const revision = companyReview === "revision_requested";

		return [
			submittedStage,
			stage(
				"Company verification",
				revision
					? "Company Manager requested corrections to the company record."
					: "Company Manager reviews the company record.",
				revision ? "attention" : "current",
				true
			),
			stage("Adviser review", adviserUpcomingDetail, "upcoming"),
			stage(
				"Student confirmation",
				confirmationUpcomingDetail,
				"upcoming"
			),
		];
	}

	if (status === "needs_revision") {
		const submittedStage = stage(
			"Registration submitted",
			submittedStageDetail(request),
			"done"
		);

		if (companyReview === "revision_requested" || companyReview === "rejected") {
			return [
				submittedStage,
				stage(
					"Company verification",
					companyReview === "rejected"
						? "Company verification was rejected."
						: "Company Manager requested corrections. Update the company step and resubmit.",
					"attention",
					true
				),
				stage("Adviser review", adviserUpcomingDetail, "upcoming"),
				stage(
					"Student confirmation",
					confirmationUpcomingDetail,
					"upcoming"
				),
			];
		}

		if (!companyVerified) {
			return [
				submittedStage,
				stage(
					"Company verification",
					"Company Manager reviews the company record.",
					"current",
					true
				),
				stage("Adviser review", adviserUpcomingDetail, "upcoming"),
				stage(
					"Student confirmation",
					confirmationUpcomingDetail,
					"upcoming"
				),
			];
		}

		return [
			submittedStage,
			stage(
				"Company verification",
				companyDoneDetail(companyReview),
				"done"
			),
			stage(
				"Adviser review",
				"Adviser requested corrections. Update the affected sections and resubmit.",
				"attention",
				true
			),
			stage(
				"Student confirmation",
				confirmationUpcomingDetail,
				"upcoming"
			),
		];
	}

	if (status === "approved") {
		return [
			stage(
				"Registration submitted",
				submittedStageDetail(request),
				"done"
			),
			stage(
				"Company verification",
				companyDoneDetail(companyReview),
				"done"
			),
			stage("Adviser review", adviserDoneDetail, "done"),
			stage(
				"Student confirmation",
				"Acknowledge the approved terms to create the placement.",
				"current",
				true
			),
		];
	}

	if (status === "confirmed") {
		return [
			stage(
				"Registration submitted",
				submittedStageDetail(request),
				"done"
			),
			stage(
				"Company verification",
				companyDoneDetail(companyReview),
				"done"
			),
			stage("Adviser review", adviserDoneDetail, "done"),
			stage(
				"Student confirmation",
				"Placement created and competing records closed.",
				"done",
				true
			),
		];
	}

	if (status === "rejected") {
		const submittedStage = stage(
			"Registration submitted",
			submittedStageDetail(request),
			"done"
		);

		if (companyVerified) {
			return [
				submittedStage,
				stage(
					"Company verification",
					companyDoneDetail(companyReview),
					"done"
				),
				stage(
					"Adviser review",
					"Adviser rejected the request.",
					"attention",
					true
				),
				stage(
					"Student confirmation",
					"Ended before confirmation.",
					"upcoming"
				),
			];
		}

		if (companyReview === "rejected") {
			return [
				submittedStage,
				stage(
					"Company verification",
					"Company verification was rejected.",
					"attention",
					true
				),
				stage(
					"Adviser review",
					"Not reached because company verification was rejected.",
					"upcoming"
				),
				stage(
					"Student confirmation",
					"Ended before confirmation.",
					"upcoming"
				),
			];
		}

		return [
			submittedStage,
			stage(
				"Company verification",
				companyReview === "pending" || companyReview === "revision_requested"
					? "Company Manager reviews the company record."
					: "Review did not reach company approval.",
				companyReview === "pending" || companyReview === "revision_requested"
					? "attention"
					: "upcoming"
			),
			stage(
				"Adviser review",
				"Review ended before approval.",
				"attention",
				true
			),
			stage(
				"Student confirmation",
				"Ended before confirmation.",
				"upcoming"
			),
		];
	}

	const submittedBeforeWithdraw =
		request.submittedAt !== null && previousStatus !== "draft";

	if (!submittedBeforeWithdraw) {
		return [
			stage(
				"Registration submitted",
				"Withdrawn before submission.",
				"ended",
				true
			),
			stage(
				"Company verification",
				"Ended before company verification.",
				"upcoming"
			),
			stage(
				"Adviser review",
				"Ended before adviser review.",
				"upcoming"
			),
			stage(
				"Student confirmation",
				"Ended before confirmation.",
				"upcoming"
			),
		];
	}

	const submittedStage = stage(
		"Registration submitted",
		submittedStageDetail(request),
		"done"
	);

	if (previousStatus === "approved") {
		return [
			submittedStage,
			stage(
				"Company verification",
				companyDoneDetail(companyReview),
				"done"
			),
			stage("Adviser review", adviserDoneDetail, "done"),
			stage(
				"Student confirmation",
				"Withdrawn after adviser approval. No placement was created.",
				"ended",
				true
			),
		];
	}

	if (previousStatus === "needs_revision") {
		if (companyReview === "revision_requested" || companyReview === "rejected") {
			return [
				submittedStage,
				stage(
					"Company verification",
					"Withdrawn while company corrections were requested.",
					"ended",
					true
				),
				stage(
					"Adviser review",
					"Ended before adviser approval.",
					"upcoming"
				),
				stage(
					"Student confirmation",
					"Ended before confirmation.",
					"upcoming"
				),
			];
		}

		return [
			submittedStage,
			stage(
				"Company verification",
				companyDoneDetail(companyReview),
				"done"
			),
			stage(
				"Adviser review",
				"Withdrawn while adviser corrections were requested.",
				"ended",
				true
			),
			stage(
				"Student confirmation",
				"Ended before confirmation.",
				"upcoming"
			),
		];
	}

	if (previousStatus === "submitted" || previousStatus === "under_review") {
		if (companyVerified) {
			return [
				submittedStage,
				stage(
					"Company verification",
					companyDoneDetail(companyReview),
					"done"
				),
				stage(
					"Adviser review",
					"Withdrawn during adviser review.",
					"ended",
					true
				),
				stage(
					"Student confirmation",
					"Ended before confirmation.",
					"upcoming"
				),
			];
		}

		return [
			submittedStage,
			stage(
				"Company verification",
				companyReview === "revision_requested"
					? "Withdrawn while company corrections were requested."
					: "Withdrawn during company verification.",
				"ended",
				true
			),
			stage(
				"Adviser review",
				"Ended before adviser review.",
				"upcoming"
			),
			stage(
				"Student confirmation",
				"Ended before confirmation.",
				"upcoming"
			),
		];
	}

	if (companyVerified) {
		return [
			submittedStage,
			stage(
				"Company verification",
				companyDoneDetail(companyReview),
				"done"
			),
			stage(
				"Adviser review",
				"Withdrawn before confirmation. No adviser decision is recorded.",
				"ended",
				true
			),
			stage(
				"Student confirmation",
				"Ended before confirmation.",
				"ended"
			),
		];
	}

	return [
		submittedStage,
		stage(
			"Company verification",
			"Withdrawn before confirmation.",
			"ended",
			true
		),
		stage(
			"Adviser review",
			"Ended before confirmation.",
			"upcoming"
		),
		stage(
			"Student confirmation",
			"Ended before confirmation.",
			"upcoming"
		),
	];
};

export const nextStepFor = (input: {
	status: string;
	companyReviewStatus: string | null;
}): { readonly action: string; readonly actor: string } => {
	if (input.status === "draft") {
		return {
			action: "Upload proof of acceptance and submit the request",
			actor: "You",
		};
	}

	if (input.status === "needs_revision") {
		return {
			action: "Correct the requested fields and resubmit",
			actor: "You",
		};
	}

	if (input.status === "approved") {
		return {
			action: "Acknowledge the approved terms and confirm placement",
			actor: "You",
		};
	}

	if (input.status === "rejected") {
		return {
			action: "No action. Start a new request if you are still eligible",
			actor: "No one",
		};
	}

	if (input.status === "withdrawn") {
		return {
			action: "No action. The request ended before confirmation",
			actor: "No one",
		};
	}

	if (input.status === "confirmed") {
		return {
			action: "Initial requirements and deployment clearance come next",
			actor: "School",
		};
	}

	if (input.companyReviewStatus === "pending") {
		return {
			action: "Verify the proposed company",
			actor: "Company Manager",
		};
	}

	if (input.companyReviewStatus === "revision_requested") {
		return {
			action: "Review the company corrections requested by the Company Manager",
			actor: "You",
		};
	}

	if (input.companyReviewStatus === "rejected") {
		return {
			action: "Company verification was rejected",
			actor: "Company Manager",
		};
	}

	return {
		action: "Review suitability, supervision and acceptance evidence",
		actor: "Adviser",
	};
};

export const feedbackSectionLabels: Record<string, string> = {
	company: "Company",
	documents: "Documents and proof",
	general: "General feedback",
	internship: "Internship",
	supervisor: "Supervisor",
};

export const affectedSections = (
	request: ExternalRequestDetailView
): string[] => [
	...new Set(
		request.feedback.flatMap((entry) => [...entry.sections])
	),
];

export const firstAffectedStep = (
	request: ExternalRequestDetailView
): number => {
	const sections = affectedSections(request);

	if (sections.includes("company")) {
		return 1;
	}

	if (sections.includes("internship")) {
		return 2;
	}

	if (sections.includes("supervisor")) {
		return 3;
	}

	if (sections.includes("documents")) {
		return 4;
	}

	return 1;
};

export const sectionHasFeedback = (
	request: ExternalRequestDetailView | null,
	section: string
): boolean => {
	if (request === null || request.feedback.length === 0) {
		return false;
	}

	return request.feedback.some(
		(entry) =>
			entry.sections.includes(section as never) ||
			entry.sections.includes("general")
	);
};

const historyLabels: Record<string, string> = {
	"external.company.save": "Company details saved",
	"external.confirm": "Placement confirmed",
	"external.documents.save": "Evidence saved",
	"external.draft.create": "Draft created",
	"external.draft.discard": "Draft discarded",
	"external.internship.save": "Internship details saved",
	"external.proof.replace": "Proof of acceptance replaced",
	"external.submit": "Submitted for review",
	"external.supervisor.save": "Supervisor details saved",
	"external.withdraw": "Request withdrawn",
};

export const historyLabel = (action: string) =>
	historyLabels[action] ?? "Registration updated";

const evidenceLabel = (value: unknown) =>
	evidenceTypeOptions.find((option) => option.value === value)?.label ?? null;

export const historyDetail = (entry: {
	readonly action: string;
	readonly metadata: Record<
		string,
		string | number | boolean | string[] | null
	> | null;
	readonly reason: string | null;
}): string[] => {
	const lines: string[] = [];
	const meta = entry.metadata;

	if (entry.reason !== null && entry.reason.trim().length > 0) {
		lines.push(`Reason: ${entry.reason}`);
	}

	if (
		(entry.action === "external.draft.create" ||
			entry.action === "external.documents.save") &&
		meta !== null &&
		typeof meta.evidenceVersion === "string"
	) {
		const label = evidenceLabel(meta.evidenceType);
		lines.push(
			`Evidence: ${label === null ? meta.evidenceVersion : `${label} · ${meta.evidenceVersion}`}`
		);
	}

	if (entry.action === "external.submit" && meta !== null) {
		if (typeof meta.resubmission === "boolean" && meta.resubmission) {
			lines.push("Resubmitted after corrections");
		}

		if (typeof meta.evidenceVersion === "string") {
			lines.push(`Evidence version: ${meta.evidenceVersion}`);
		}

		if (typeof meta.companyReviewStatus === "string") {
			lines.push(
				`Company review: ${companyReviewMeta(meta.companyReviewStatus).label}`
			);
		}
	}

	if (entry.action === "external.proof.replace" && meta !== null) {
		if (
			typeof meta.previousEvidenceVersion === "string" &&
			meta.previousEvidenceVersion !== "none"
		) {
			const label = evidenceLabel(meta.previousEvidenceType);
			lines.push(
				`Previous version: ${label === null ? meta.previousEvidenceVersion : `${label} · ${meta.previousEvidenceVersion}`}`
			);
		}

		if (typeof meta.evidenceVersion === "string") {
			lines.push(`New version: ${meta.evidenceVersion}`);
		}

		if (typeof meta.previousFileSlug === "string") {
			lines.push("Earlier versions stay in the file history and can be downloaded below");
		}
	}

	if (entry.action === "external.withdraw" && meta !== null) {
		if (typeof meta.previousStatus === "string") {
			lines.push(
				`Withdrawn from: ${externalStatusMeta(meta.previousStatus).label}`
			);
		}
	}

	if (entry.action === "external.confirm" && meta !== null) {
		if (typeof meta.closedApplicationCount === "number") {
			lines.push(
				`Closed ${meta.closedApplicationCount} competing ${meta.closedApplicationCount === 1 ? "application" : "applications"}`
			);
		}

		if (typeof meta.withdrawnOfferCount === "number") {
			lines.push(
				`Withdrew ${meta.withdrawnOfferCount} pending ${meta.withdrawnOfferCount === 1 ? "offer" : "offers"}`
			);
		}

		if (typeof meta.requiredHoursSnapshot === "number") {
			lines.push(`Required hours: ${meta.requiredHoursSnapshot}`);
		}
	}

	return lines;
};

export const companyModeLabel = (mode: string) =>
	mode === "verified" ? "Existing verified company" : "New company proposal";

export const companySourceLabel = (source: string) =>
	source === "student_submitted"
		? "Proposed by a student"
		: "Registered by an employer";

export const companyStatusLabel = (status: string) => {
	const labels: Record<string, string> = {
		archived: "Archived",
		draft: "Draft",
		inactive: "Inactive",
		needs_revision: "Needs revision",
		pending_verification: "Pending verification",
		rejected: "Rejected",
		suspended: "Suspended",
		verified: "Verified",
	};

	return labels[status] ?? "Not set";
};

export const stepUrl = (
	step: number,
	requestSlug: string | null,
	extra?: Record<string, string>
) => {
	const params = new URLSearchParams();

	if (requestSlug !== null && requestSlug.length > 0) {
		params.set("request", requestSlug);
	}

	params.set("step", String(step));

	for (const [key, value] of Object.entries(extra ?? {})) {
		if (value.trim().length > 0) {
			params.set(key, value.trim());
		}
	}

	return `/student/external/new?${params.toString()}`;
};

export const searchUrl = (input: {
	company: string;
	query: string;
	requestSlug: string | null;
	step: number;
}) => {
	const params = new URLSearchParams();

	if (input.requestSlug !== null && input.requestSlug.length > 0) {
		params.set("request", input.requestSlug);
	}

	params.set("step", String(input.step));

	if (input.company.trim().length > 0) {
		params.set("company", input.company.trim());
	}

	if (input.query.trim().length > 0) {
		params.set("q", input.query.trim());
	}

	return `/student/external/new?${params.toString()}`;
};
