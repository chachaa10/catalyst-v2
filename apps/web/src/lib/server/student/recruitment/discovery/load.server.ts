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
import { discoveredPostingWithCopy } from "#lib/features/student/recruitment/shared/application-copy.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import {
  parseCompanyDirectoryQuery,
  parseDiscoveryQuery,
  returnHrefFrom,
} from "./query.server.ts";

const messageOf = (cause: unknown) => diagnose(cause).message;

export const loadExploreData = async (url: URL, locals: App.Locals) => {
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
      } satisfies ExplorePageData;
    }

    return {
      kind: "companies",
      query,
      result: result.value,
    } satisfies ExplorePageData;
  }

  const result = await runServerEffect(discoverPostings({ actor, query }));

  if (!result.ok) {
    return {
      kind: "error",
      message: messageOf(result.error),
      query,
    } satisfies ExplorePageData;
  }

  const activeQuery = {
    ...query,
    tab: result.value.activeTab,
  };

  let selectedPosting =
    query.posting === null
      ? null
      : (result.value.items.find((item) => item.slug === query.posting) ??
        null);

  if (query.posting !== null && selectedPosting === null) {
    const detailResult = await runServerEffect(
      getDiscoveryPosting({ actor, postingId: query.posting })
    );

    if (detailResult.ok) {
      selectedPosting = detailResult.value;
    }
  }

  if (query.posting !== null && selectedPosting === null) {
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

  const chosenPosting = selectedPosting ?? result.value.items[0] ?? null;

  const selected =
    chosenPosting === null
      ? null
      : discoveredPostingWithCopy(chosenPosting);

  return {
    kind: "postings",
    query: activeQuery,
    result: result.value,
    selected,
  } satisfies ExplorePageData;
};

export const loadPostingsFeed = async (url: URL, locals: App.Locals) => {
  const actor = await requireStudent(locals);
  const query = parseDiscoveryQuery(url);
  const postingTab = query.tab === "companies" ? "all" : query.tab;
  const result = await runServerEffect(
    discoverPostings({
      actor,
      query: {
        ...query,
        posting: null,
        tab: postingTab,
      },
    })
  );

  if (!result.ok) {
    return {
      ok: false,
      message: messageOf(result.error),
    } as const;
  }

  return {
    ok: true,
    value: {
      query: {
        ...query,
        posting: null,
        tab: result.value.activeTab,
      },
      result: result.value,
    },
  } as const;
};

export const loadPostingDetailData = async (
  postingId: string,
  url: URL,
  locals: App.Locals
) => {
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
    } satisfies PostingDetailData;
  }

  return {
    kind: "ready",
    detailHref: `${url.pathname}${url.search}`,
    posting: discoveredPostingWithCopy(result.value),
    returnHref,
  } satisfies PostingDetailData;
};

export const loadCompanyProfileData = async (
  companyId: string,
  locals: App.Locals
) => {
  const actor = await requireStudent(locals);

  const result = await runServerEffect(
    getVerifiedCompanyProfile({ actor, companyId })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND") {
      error(404, "Company not found.");
    }

    return {
      kind: "error",
      message: failure.message,
    } satisfies CompanyProfileData;
  }

  return { kind: "ready", company: result.value } satisfies CompanyProfileData;
};

export const loadSavedPageData = async (locals: App.Locals) => {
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
    ),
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
    } satisfies SavedPageData;
  }

  const searches = await Promise.all(
    searchResult.value.map(async (search) => {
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
      } satisfies SavedSearchListItem;
    })
  );

  return {
    bookmarks,
    facets,
    searches: { ok: true, value: searches },
  } satisfies SavedPageData;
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
