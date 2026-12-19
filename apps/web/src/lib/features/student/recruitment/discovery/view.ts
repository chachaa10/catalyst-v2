import type {
	AllowanceFilter,
	ClosingFilter,
	DiscoveryCriteria,
	DiscoveryFacets,
	DiscoveryQuery,
	DiscoverySort,
	DiscoveryTab,
	EligibilityFilter,
	ScheduleFilter,
	ScheduleCategory,
} from "@catalyst-v2/core/internships";

import { formatStudentDate } from "#lib/features/student/format.ts";

export const postingTabOptions: readonly { label: string; value: DiscoveryTab }[] = [
	{ label: "Recommended", value: "recommended" },
	{ label: "All internships", value: "all" },
	{ label: "Companies", value: "companies" }
];

export const sortOptions: readonly { label: string; value: DiscoverySort }[] = [
	{ label: "Best match", value: "match" },
	{ label: "Newest", value: "newest" },
	{ label: "Closing soon", value: "closing" },
	{ label: "Available slots", value: "slots" },
	{ label: "Highest allowance", value: "allowance" }
];

export const allowanceOptions: readonly { label: string; value: AllowanceFilter }[] = [
	{ label: "All allowances", value: "all" },
	{ label: "Paid", value: "paid" },
	{ label: "Unpaid", value: "unpaid" }
];

export const scheduleOptions: readonly { label: string; value: ScheduleFilter }[] = [
	{ label: "Any schedule", value: "all" },
	{ label: "Full day", value: "full_day" },
	{ label: "Half day", value: "half_day" },
	{ label: "Other schedule", value: "other" }
];

export const closingOptions: readonly { label: string; value: ClosingFilter }[] = [
	{ label: "Any closing date", value: "any" },
	{ label: "Within 7 days", value: "7" },
	{ label: "Within 30 days", value: "30" },
	{ label: "Within 90 days", value: "90" }
];

export const eligibilityOptions: readonly { label: string; value: EligibilityFilter }[] = [
	{ label: "All internships", value: "all" },
	{ label: "Eligible for me", value: "eligible" }
];

export const scheduleCategoryLabels: Record<ScheduleCategory, string> = {
	full_day: "Full day",
	half_day: "Half day",
	other: "Other schedule"
};

export const emptyCriteria: DiscoveryCriteria = {
	allowance: "all",
	closing: "any",
	eligibility: "all",
	industry: "all",
	location: "",
	program: "all",
	q: "",
	schedule: "all",
	skills: [],
	sort: "match",
	startFrom: "",
	startTo: "",
	tab: "all"
};

export interface BrowseLinkState {
	allowance?: AllowanceFilter;
	closing?: ClosingFilter;
	eligibility?: EligibilityFilter;
	industry?: string;
	location?: string;
	page?: number;
	posting?: string | null;
	program?: string;
	q?: string;
	savedSearch?: string | null;
	schedule?: ScheduleFilter;
	skills?: readonly string[];
	sort?: DiscoverySort;
	startFrom?: string;
	startTo?: string;
	tab?: DiscoveryTab | null;
}

export const buildPostingsQuery = (state: BrowseLinkState) => {
	const params = new URLSearchParams();

	if (state.tab !== undefined && state.tab !== null) {
		params.set("tab", state.tab);
	}

	if (state.q !== undefined && state.q.trim().length > 0) {
		params.set("q", state.q.trim());
	}

	if (state.location !== undefined && state.location.trim().length > 0) {
		params.set("location", state.location.trim());
	}

	if (state.program !== undefined && state.program !== "all" && state.program.length > 0) {
		params.set("program", state.program);
	}

	for (const skill of state.skills ?? []) {
		if (skill.trim().length > 0) {
			params.append("skills", skill.trim());
		}
	}

	if (state.industry !== undefined && state.industry !== "all" && state.industry.length > 0) {
		params.set("industry", state.industry);
	}

	if (state.allowance !== undefined && state.allowance !== "all") {
		params.set("allowance", state.allowance);
	}

	if (state.schedule !== undefined && state.schedule !== "all") {
		params.set("schedule", state.schedule);
	}

	if (state.closing !== undefined && state.closing !== "any") {
		params.set("closing", state.closing);
	}

	if (state.startFrom !== undefined && state.startFrom.length > 0) {
		params.set("startFrom", state.startFrom);
	}

	if (state.startTo !== undefined && state.startTo.length > 0) {
		params.set("startTo", state.startTo);
	}

	if (state.eligibility !== undefined && state.eligibility !== "all") {
		params.set("eligibility", state.eligibility);
	}

	if (state.sort !== undefined) {
		params.set("sort", state.sort);
	}

	if (state.page !== undefined && state.page > 1) {
		params.set("page", String(state.page));
	}

	if (state.posting !== undefined && state.posting !== null && state.posting.length > 0) {
		params.set("posting", state.posting);
	}

	if (state.savedSearch !== undefined && state.savedSearch !== null && state.savedSearch.length > 0) {
		params.set("savedSearch", state.savedSearch);
	}

	return params.toString();
};

export const buildPostingsHref = (state: BrowseLinkState) => {
	const query = buildPostingsQuery(state);

	return query.length > 0 ? `/student/postings?${query}` : "/student/postings";
};

export const buildPostingHref = (slug: string, returnQuery?: string) => {
	const base = `/student/postings/${encodeURIComponent(slug)}`;

	return returnQuery !== undefined && returnQuery.length > 0
		? `${base}?from=${encodeURIComponent(returnQuery)}`
		: base;
};

export const buildCompanyHref = (slug: string) =>
	`/student/companies/${encodeURIComponent(slug)}`;

export const safeWebsiteHref = (value: string | null | undefined) => {
	if (value === null || value === undefined) {
		return null;
	}

	const trimmed = value.trim();

	if (trimmed.length === 0) {
		return null;
	}

	const candidate = /^https?:\/\//iu.test(trimmed)
		? trimmed
		: `https://${trimmed}`;

	return /^https?:\/\/[^\s]+$/iu.test(candidate) ? candidate : null;
};

export const buildSavedSearchRerunHref = (
	criteria: DiscoveryCriteria,
	savedSearchKey: string | null = null
) =>
	buildPostingsHref({
		...criteria,
		page: 1,
		posting: null,
		savedSearch: savedSearchKey
	});

export const criteriaFromQuery = (
	query: DiscoveryQuery,
	tab: DiscoveryTab
): DiscoveryCriteria => ({
	allowance: query.allowance,
	closing: query.closing,
	eligibility: query.eligibility,
	industry: query.industry,
	location: query.location,
	program: query.program,
	q: query.q,
	schedule: query.schedule,
	skills: query.skills,
	sort: query.sort,
	startFrom: query.startFrom,
	startTo: query.startTo,
	tab,
});

export const criteriaLinkState = (
	criteria: DiscoveryCriteria,
	extras: { page?: number; posting?: string | null; savedSearch?: string | null } = {}
): BrowseLinkState => ({
	...criteria,
	...extras
});

export const activeSecondaryFilterCount = (criteria: DiscoveryCriteria) => {
	let count = 0;

	if (criteria.program !== "all" && criteria.program.length > 0) {
		count += 1;
	}

	count += criteria.skills.length;

	if (criteria.industry !== "all" && criteria.industry.length > 0) {
		count += 1;
	}

	if (criteria.allowance !== "all") {
		count += 1;
	}

	if (criteria.schedule !== "all") {
		count += 1;
	}

	if (criteria.closing !== "any") {
		count += 1;
	}

	if (criteria.startFrom.length > 0) {
		count += 1;
	}

	if (criteria.startTo.length > 0) {
		count += 1;
	}

	if (criteria.eligibility !== "all") {
		count += 1;
	}

	return count;
};

export const hasActiveSearch = (criteria: DiscoveryCriteria) =>
	criteria.q.trim().length > 0 || criteria.location.trim().length > 0;

export const criteriaSummary = (
	criteria: DiscoveryCriteria,
	facets: Pick<DiscoveryFacets, "programs"> | null = null
) => {
	const parts: string[] = [];

	if (criteria.tab === "recommended") {
		parts.push("Recommended");
	}

	if (criteria.q.trim().length > 0) {
		parts.push(`Keywords: ${criteria.q.trim()}`);
	}

	if (criteria.location.trim().length > 0) {
		parts.push(`Location: ${criteria.location.trim()}`);
	}

	if (criteria.program !== "all" && criteria.program.length > 0) {
		const programLabel =
			facets?.programs
				.find((program) => program.slug === criteria.program)
				?.label.split(" — ")[0] ?? criteria.program;

		parts.push(`Program: ${programLabel}`);
	}

	if (criteria.skills.length > 0) {
		parts.push(`Skills: ${criteria.skills.join(", ")}`);
	}

	if (criteria.industry !== "all" && criteria.industry.length > 0) {
		parts.push(`Industry: ${criteria.industry}`);
	}

	if (criteria.allowance === "paid") {
		parts.push("Paid allowance");
	}

	if (criteria.allowance === "unpaid") {
		parts.push("Unpaid");
	}

	if (criteria.schedule !== "all") {
		parts.push(
			`Schedule: ${scheduleOptions.find((option) => option.value === criteria.schedule)?.label ?? criteria.schedule}`
		);
	}

	if (criteria.closing !== "any") {
		parts.push(
			`Closing: ${closingOptions.find((option) => option.value === criteria.closing)?.label ?? criteria.closing}`
		);
	}

	if (criteria.startFrom.length > 0) {
		parts.push(`Starts from: ${formatStudentDate(criteria.startFrom)}`);
	}

	if (criteria.startTo.length > 0) {
		parts.push(`Starts until: ${formatStudentDate(criteria.startTo)}`);
	}

	if (criteria.eligibility === "eligible") {
		parts.push("Eligible for me");
	}

	if (criteria.sort !== "match") {
		parts.push(
			`Sort: ${sortOptions.find((option) => option.value === criteria.sort)?.label ?? criteria.sort}`
		);
	}

	return parts.length > 0 ? parts : ["All available internships"];
};

export const postingKeySkills = (
	required: readonly { name: string }[],
	preferred: readonly { name: string }[]
) => {
	const seen = new Set<string>();
	const names: string[] = [];

	for (const skill of [...required, ...preferred]) {
		const key = skill.name.toLowerCase();

		if (!seen.has(key)) {
			seen.add(key);
			names.push(skill.name);
		}
	}

	return names;
};

export const pageRangeLabel = (page: number, pageCount: number, total: number) =>
	total === 0 ? "No results" : `Page ${page} of ${Math.max(1, pageCount)} · ${total} ${total === 1 ? "result" : "results"}`;
