import {
	defaultDiscoveryCriteria,
	discoverPostings,
	getDiscoveryPosting,
	getVerifiedCompanyProfile,
	listSavedBookmarks,
	listSavedSearches,
	listVerifiedCompanies,
} from "@catalyst-v2/core/internships";
import { error, redirect } from "@sveltejs/kit";

import type {
	CompanyProfileData,
	ExplorePageData,
	PostingDetailData,
	SavedPageData,
	SavedSearchListItem,
} from "#lib/features/student/recruitment/discovery/types.ts";
import {
	buildPostingsHref,
	buildPostingsQuery,
	buildSavedSearchRerunHref,
} from "#lib/features/student/recruitment/discovery/view.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import {
	parseCompanyDirectoryQuery,
	parseDiscoveryQuery,
	returnHrefFrom,
} from "./query.server.ts";

const messageOf = (cause: unknown) => diagnose(cause).message;

export const loadExploreData = async (
	url: URL,
	locals: App.Locals
): Promise<ExplorePageData> => {
	const actor = await requireStudent(locals);
	const query = parseDiscoveryQuery(url);

	if (query.tab === "companies") {
		const result = await runServerEffect(
			listVerifiedCompanies({
				actor,
				query: parseCompanyDirectoryQuery(url),
			})
		);

		if (!result.ok) {
			return {
				kind: "error",
				message: messageOf(result.error),
				query,
			};
		}

		return { kind: "companies", query, result: result.value };
	}

	const result = await runServerEffect(discoverPostings({ actor, query }));

	if (!result.ok) {
		return {
			kind: "error",
			message: messageOf(result.error),
			query,
		};
	}

	const activeQuery = {
		...query,
		tab: result.value.activeTab,
	};

	if (
		query.posting !== null &&
		!result.value.items.some((item) => item.slug === query.posting)
	) {
		redirect(
			307,
			buildPostingsHref({
				allowance: activeQuery.allowance,
				closing: activeQuery.closing,
				eligibility: activeQuery.eligibility,
				industry: activeQuery.industry,
				location: activeQuery.location,
				page: result.value.page,
				posting: null,
				program: activeQuery.program,
				q: activeQuery.q,
				savedSearch: activeQuery.savedSearch,
				schedule: activeQuery.schedule,
				skills: activeQuery.skills,
				sort: activeQuery.sort,
				startFrom: activeQuery.startFrom,
				startTo: activeQuery.startTo,
				tab: result.value.activeTab,
			})
		);
	}

	const selected =
		(query.posting !== null
			? result.value.items.find((item) => item.slug === query.posting)
			: undefined) ??
		result.value.items[0] ??
		null;

	return {
		kind: "postings",
		query: activeQuery,
		result: result.value,
		selected,
	};
};

export const loadPostingDetailData = async (
	postingId: string,
	url: URL,
	locals: App.Locals
): Promise<PostingDetailData> => {
	const actor = await requireStudent(locals);
	const returnHref = returnHrefFrom(url.searchParams.get("from"));
	const result = await runServerEffect(
		getDiscoveryPosting({ actor, postingId })
	);

	if (!result.ok) {
		const failure = diagnose(result.error);

		if (failure.code === "NOT_FOUND") {
			error(404, "Posting not found.");
		}

		return {
			kind: "error",
			message: failure.message,
			returnHref,
		};
	}

	return {
		kind: "ready",
		detailHref: `${url.pathname}${url.search}`,
		posting: result.value,
		returnHref,
	};
};

export const loadCompanyProfileData = async (
	companyId: string,
	locals: App.Locals
): Promise<CompanyProfileData> => {
	const actor = await requireStudent(locals);
	const result = await runServerEffect(
		getVerifiedCompanyProfile({ actor, companyId })
	);

	if (!result.ok) {
		const failure = diagnose(result.error);

		if (failure.code === "NOT_FOUND") {
			error(404, "Company not found.");
		}

		return { kind: "error", message: failure.message };
	}

	return { kind: "ready", company: result.value };
};

export const loadSavedPageData = async (
	locals: App.Locals
): Promise<SavedPageData> => {
	const actor = await requireStudent(locals);
	const [bookmarkResult, searchResult, facetResult] = await Promise.all([
		runServerEffect(listSavedBookmarks({ actor })),
		runServerEffect(listSavedSearches({ actor })),
		runServerEffect(
			discoverPostings({
				actor,
				query: {
					...defaultDiscoveryCriteria,
					page: 1,
					posting: null,
					savedSearch: null,
					tab: null,
				},
			})
		)
	]);

	const facets = facetResult.ok ? facetResult.value.facets : null;

	const bookmarks: SavedPageData["bookmarks"] = bookmarkResult.ok
		? { ok: true, value: bookmarkResult.value }
		: { message: messageOf(bookmarkResult.error), ok: false };

	if (!searchResult.ok) {
		return {
			bookmarks,
			facets,
			searches: { message: messageOf(searchResult.error), ok: false },
		};
	}

	const searches = await Promise.all(
		searchResult.value.map(async (search): Promise<SavedSearchListItem> => {
			const preview = await runServerEffect(
				discoverPostings({
					actor,
					query: {
						...search.criteria,
						page: 1,
						posting: null,
						savedSearch: null,
					},
				})
			);

			return {
				...search,
				liveCount: preview.ok ? preview.value.resultCount : null,
				rerunHref: buildSavedSearchRerunHref(search.criteria, search.key),
			};
		})
	);

	return { bookmarks, facets, searches: { ok: true, value: searches } };
};

export const listingReturnQuery = (
	query: Parameters<typeof buildPostingsQuery>[0],
	postingSlug: string
) =>
	buildPostingsQuery({
		allowance: query.allowance,
		closing: query.closing,
		eligibility: query.eligibility,
		industry: query.industry,
		location: query.location,
		page: query.page,
		posting: postingSlug,
		program: query.program,
		q: query.q,
		savedSearch: query.savedSearch,
		schedule: query.schedule,
		skills: query.skills,
		sort: query.sort,
		startFrom: query.startFrom,
		startTo: query.startTo,
		tab: query.tab,
	});
