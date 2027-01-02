import {
  discoveryCriteriaSchema,
  savedSearchNameSchema,
} from "@core/modules/internships/discovery.contract";
import type {
  BookmarkMutationResult,
  BookmarkRecord,
  CompanyDirectoryQuery,
  CompanyDirectoryResult,
  CompanyProfileView,
  CompanyPublicInfo,
  DeletedSavedSearch,
  DiscoveredPosting,
  DiscoveryCriteria,
  DiscoveryQuery,
  DiscoveryResult,
  DiscoveryTab,
  SavedBookmarksResult,
  SavedSearchRecord,
  SavedSearchRenameResult,
  SavedSearchView,
  UnavailableBookmark,
} from "@core/modules/internships/domain/discovery";
import {
  bookmarkReasonLabel,
  bookmarkStateOf,
  defaultTabFor,
  discoveryPageSize,
  filterDiscoveredPostings,
  normalizeSavedSearchCriteria,
  philippineDateKey,
  postingIsVisible,
  profileIsSufficient,
  sortDiscoveredPostings,
  toDiscoveredPosting,
} from "@core/modules/internships/domain/discovery";
import {
  discoverySearchQueryIsEmpty,
  normalizeDiscoverySearchQuery,
} from "@core/modules/internships/domain/discovery-search";
import type { DiscoverySearchMetadata } from "@core/modules/internships/domain/discovery-search";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Option, Schema } from "effect";

import {
  internshipForbiddenError,
  internshipNotFoundError,
  internshipValidationError,
} from "./internship-errors";
import { InternshipsRepository } from "./ports/internships-repository";
import { authorizeInternship } from "./transaction";

export const defaultDiscoveryCriteria: DiscoveryCriteria = {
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
  tab: "all",
};

const requireStudent = (actor: Actor) =>
  actor.role === "student"
    ? Effect.void
    : Effect.fail(
        internshipForbiddenError(
          "internship_discovery_belongs_to_the_student_account"
        )
      );

const legacySavedSearchCriteria = Schema.Struct({
  ...discoveryCriteriaSchema.fields,
  sort: Schema.Union([
    discoveryCriteriaSchema.fields.sort,
    Schema.Literal("allowance"),
  ]),
});

const decodeCriteria = (filters: SavedSearchRecord["filters"]) => {
  const decoded = Schema.decodeUnknownOption(legacySavedSearchCriteria)(
    filters
  );

  if (Option.isNone(decoded)) {
    return defaultDiscoveryCriteria;
  }

  return normalizeSavedSearchCriteria({
    ...decoded.value,
    schedule: "all",
    sort: decoded.value.sort === "allowance" ? "match" : decoded.value.sort,
    startFrom: "",
    startTo: "",
  });
};

const toSavedSearchView = (record: SavedSearchRecord) => ({
  createdAt: record.createdAt,
  criteria: decodeCriteria(record.filters),
  key: record.key,
  name: record.name,
  updatedAt: record.updatedAt,
});

const loadDiscoveryState = Effect.fn("internships.loadDiscoveryState")(
  function* loadDiscoveryState(input: { actor: Actor; now: Date }) {
    const repository = yield* InternshipsRepository;

    const profile = yield* repository.readDiscoveryProfile({
      now: input.now,
      userId: input.actor.userId,
    });

    const records = yield* repository.listDiscoveryPostings({ now: input.now });
    const weights = yield* repository.readDiscoveryMatchWeights;
    const todayKey = philippineDateKey(input.now);

    const visible = records
      .map((record) => toDiscoveredPosting(record, profile, weights))
      .filter((item) => postingIsVisible(item, todayKey));

    return { profile, todayKey, visible };
  }
);

const facetsOf = (
  items: readonly DiscoveredPosting[],
  programs: readonly { readonly label: string; readonly slug: string }[]
) => {
  const industries = [
    ...new Set(items.map((item) => item.company.industry)),
  ].toSorted((left, right) => left.localeCompare(right));

  const skills = [
    ...new Set(
      items.flatMap((item) => [
        ...item.requiredSkills.map((skill) => skill.name),
        ...item.preferredSkills.map((skill) => skill.name),
      ])
    ),
  ].toSorted((left, right) => left.localeCompare(right));

  return {
    industries,
    programs: [...programs],
    skills,
  };
};

const criteriaFromQuery = (query: DiscoveryQuery, tab: DiscoveryTab) => ({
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

const currentTime = Effect.gen(function* currentTimeEffect() {
  const now = yield* DateTime.now;

  return DateTime.toDateUtc(now);
});

const matchDiscoveryPostings = Effect.fn("internships.matchDiscoveryPostings")(
  function* matchDiscoveryPostings(input: {
    criteria: DiscoveryCriteria;
    state: {
      readonly todayKey: string;
      readonly visible: readonly DiscoveredPosting[];
    };
  }) {
    const repository = yield* InternshipsRepository;
    const searchQuery = normalizeDiscoverySearchQuery(input.criteria.q);
    const searchEnabled = !discoverySearchQueryIsEmpty(searchQuery);

    const searchOutcome = searchEnabled
      ? yield* repository.searchDiscoveryPostingIds({ query: searchQuery })
      : null;

    const searchUsed =
      searchOutcome !== null && searchOutcome.kind === "matched";

    const candidateIds = searchUsed ? new Set(searchOutcome.postingIds) : null;

    const candidateItems =
      candidateIds === null
        ? input.state.visible
        : input.state.visible.filter((item) => candidateIds.has(item.id));

    const filterCriteria =
      candidateIds === null ? input.criteria : { ...input.criteria, q: "" };

    let searchMode: DiscoverySearchMetadata["mode"] = "empty";

    if (searchEnabled) {
      searchMode = searchUsed ? "postgres" : "fallback";
    }

    const searchMetadata = {
      candidateCount: searchUsed ? searchOutcome.postingIds.length : null,
      durationMs: searchOutcome?.durationMs ?? 0,
      mode: searchMode,
    } satisfies DiscoverySearchMetadata;

    const filtered = filterDiscoveredPostings(
      candidateItems,
      filterCriteria,
      input.state.todayKey
    );

    return { filtered, searchMetadata };
  }
);

export const discoverPostings = Effect.fn("internships.discoverPostings")(
  function* discoverPostings(input: { actor: Actor; query: DiscoveryQuery }) {
    yield* requireStudent(input.actor);
    yield* authorizeInternship({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetType: "posting",
    });

    const now = yield* currentTime;
    const state = yield* loadDiscoveryState({ actor: input.actor, now });
    const repository = yield* InternshipsRepository;
    const programs = yield* repository.listDiscoveryPrograms;
    const profileSufficient = profileIsSufficient(state.profile);
    const defaultTab = defaultTabFor(profileSufficient);
    const requestedTab = input.query.tab ?? defaultTab;

    const activeTab: DiscoveryTab =
      requestedTab === "companies" ? "all" : requestedTab;

    const criteria = criteriaFromQuery(input.query, activeTab);

    const { filtered, searchMetadata } = yield* matchDiscoveryPostings({
      criteria,
      state,
    });

    const sorted = sortDiscoveredPostings(
      filtered,
      input.query.sort,
      activeTab === "recommended" ? "recommended" : "all"
    );

    const resultCount = sorted.length;
    const pageCount = Math.ceil(resultCount / discoveryPageSize);

    const page = Math.min(
      Math.max(1, input.query.page),
      Math.max(1, pageCount)
    );

    const start = (page - 1) * discoveryPageSize;
    const items = sorted.slice(start, start + discoveryPageSize);
    let activeSavedSearch: SavedSearchView | null = null;

    if (input.query.savedSearch !== null) {
      const saved = yield* repository.listSavedSearches({
        studentId: input.actor.userId,
      });

      const match = saved.find((row) => row.key === input.query.savedSearch);

      if (match !== undefined) {
        activeSavedSearch = toSavedSearchView(match);
      }
    }

    return {
      activeSavedSearch,
      activeTab,
      defaultTab,
      facets: facetsOf(state.visible, programs),
      items,
      page,
      pageCount,
      pageSize: discoveryPageSize,
      profileSufficient,
      resultCount,
      search: searchMetadata,
    } satisfies DiscoveryResult;
  }
);

export const countSavedSearchPreviews = Effect.fn(
  "internships.countSavedSearchPreviews"
)(function* countSavedSearchPreviews(input: {
  actor: Actor;
  criteria: readonly DiscoveryCriteria[];
}) {
  yield* requireStudent(input.actor);
  yield* authorizeInternship({
    action: "read",
    actor: input.actor,
    resource: "posting",
    targetType: "posting",
  });

  if (input.criteria.length === 0) {
    return [];
  }

  const now = yield* currentTime;
  const state = yield* loadDiscoveryState({ actor: input.actor, now });

  return yield* Effect.forEach(
    input.criteria,
    (criteria) =>
      matchDiscoveryPostings({ criteria, state }).pipe(
        Effect.map(({ filtered }) => filtered.length)
      ),
    { concurrency: 1 }
  );
});

export const getDiscoveryPosting = Effect.fn("internships.getDiscoveryPosting")(
  function* getDiscoveryPosting(input: { actor: Actor; postingId: string }) {
    yield* requireStudent(input.actor);
    yield* authorizeInternship({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetType: "posting",
    });
    const now = yield* currentTime;
    const state = yield* loadDiscoveryState({ actor: input.actor, now });
    const posting = state.visible.find((item) => item.slug === input.postingId);

    if (posting === undefined) {
      return yield* internshipNotFoundError("posting_not_found");
    }

    return posting;
  }
);

const normalizeSearchText = (value: string) =>
  value.toLowerCase().replaceAll(/\s+/gu, " ").trim();

const toCompanyDirectoryItem = (
  company: CompanyPublicInfo,
  activeOpenings: number
) => ({ ...company, activeOpenings });

export const listVerifiedCompanies = Effect.fn(
  "internships.listVerifiedCompanies"
)(function* listVerifiedCompanies(input: {
  actor: Actor;
  query: CompanyDirectoryQuery;
}) {
  yield* requireStudent(input.actor);
  yield* authorizeInternship({
    action: "read",
    actor: input.actor,
    resource: "company",
    targetType: "company",
  });
  const now = yield* currentTime;
  const state = yield* loadDiscoveryState({ actor: input.actor, now });
  const repository = yield* InternshipsRepository;
  const companies = yield* repository.listPublicCompanies;

  const industries = [
    ...new Set(companies.map((company) => company.industry)),
  ].toSorted((left, right) => left.localeCompare(right));

  const search = normalizeSearchText(input.query.q);
  const location = normalizeSearchText(input.query.location);
  const industry = normalizeSearchText(input.query.industry);

  const filtered = companies.filter((company) => {
    if (search.length > 0) {
      const haystack = normalizeSearchText(
        `${company.name} ${company.industry} ${company.address}`
      );

      if (!haystack.includes(search)) {
        return false;
      }
    }

    if (
      industry.length > 0 &&
      industry !== "all" &&
      normalizeSearchText(company.industry) !== industry
    ) {
      return false;
    }

    if (
      location.length > 0 &&
      !normalizeSearchText(company.address).includes(location)
    ) {
      return false;
    }

    return true;
  });

  const counted = filtered.map((company) =>
    toCompanyDirectoryItem(
      company,
      state.visible.filter((item) => item.company.slug === company.slug).length
    )
  );

  const total = counted.length;
  const pageCount = Math.ceil(total / discoveryPageSize);
  const page = Math.min(Math.max(1, input.query.page), Math.max(1, pageCount));
  const start = (page - 1) * discoveryPageSize;

  return {
    industries,
    items: counted.slice(start, start + discoveryPageSize),
    page,
    pageCount,
    pageSize: discoveryPageSize,
    total,
  } satisfies CompanyDirectoryResult;
});

export const getVerifiedCompanyProfile = Effect.fn(
  "internships.getVerifiedCompanyProfile"
)(function* getVerifiedCompanyProfile(input: {
  actor: Actor;
  companyId: string;
}) {
  yield* requireStudent(input.actor);
  yield* authorizeInternship({
    action: "read",
    actor: input.actor,
    resource: "company",
    targetType: "company",
  });
  const repository = yield* InternshipsRepository;
  const company = yield* repository.getPublicCompany(input.companyId);

  if (company === null) {
    return yield* internshipNotFoundError("company_not_found");
  }

  const now = yield* currentTime;
  const state = yield* loadDiscoveryState({ actor: input.actor, now });

  const openings = sortDiscoveredPostings(
    state.visible.filter((item) => item.company.slug === company.slug),
    "closing",
    "all"
  );

  return {
    ...company,
    activeOpenings: openings.length,
    openings,
  } satisfies CompanyProfileView;
});

export const listSavedBookmarks = Effect.fn("internships.listSavedBookmarks")(
  function* listSavedBookmarks(input: { actor: Actor }) {
    yield* requireStudent(input.actor);
    yield* authorizeInternship({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetType: "posting",
    });
    const now = yield* currentTime;
    const repository = yield* InternshipsRepository;

    const [state, records] = yield* Effect.all([
      loadDiscoveryState({ actor: input.actor, now }),
      repository.listBookmarkRecords({ now, userId: input.actor.userId }),
    ]);

    const visibleBySlug = new Map(
      state.visible.map((item) => [item.slug, item])
    );

    const available: DiscoveredPosting[] = [];
    const unavailable: UnavailableBookmark[] = [];

    for (const record of records) {
      const bookmarkState = bookmarkStateOf(record, state.todayKey);

      if (bookmarkState === "available") {
        const item = visibleBySlug.get(record.postingSlug);

        if (item !== undefined) {
          available.push({ ...item, saved: true });
        }

        continue;
      }

      const detailsAllowed =
        bookmarkState === "closed" ||
        bookmarkState === "deadline_passed" ||
        bookmarkState === "filled";

      unavailable.push({
        companyName: detailsAllowed ? record.companyName : null,
        deadline: detailsAllowed ? record.deadline : null,
        location: detailsAllowed ? record.location : null,
        postingSlug: record.postingSlug,
        reason: bookmarkReasonLabel(bookmarkState),
        state: bookmarkState,
        title: detailsAllowed ? record.title : null,
      });
    }

    return { available, unavailable } satisfies SavedBookmarksResult;
  }
);

const bookmarkResultOf = (record: BookmarkRecord, todayKey: string) => {
  const bookmarkState = bookmarkStateOf(record, todayKey);
  const available = bookmarkState === "available";

  const detailsAllowed =
    available ||
    bookmarkState === "closed" ||
    bookmarkState === "deadline_passed" ||
    bookmarkState === "filled";

  return {
    available,
    companyName: detailsAllowed ? record.companyName : null,
    postingId: record.postingSlug,
    saved: false,
    title: detailsAllowed ? record.title : null,
  };
};

export const setPostingBookmark = Effect.fn("internships.setPostingBookmark")(
  function* setPostingBookmark(input: {
    actor: Actor;
    postingId: string;
    saved: boolean;
  }) {
    yield* requireStudent(input.actor);
    yield* authorizeInternship({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetType: "posting",
    });
    const now = yield* currentTime;
    const repository = yield* InternshipsRepository;

    if (input.saved) {
      const state = yield* loadDiscoveryState({ actor: input.actor, now });

      const item = state.visible.find(
        (posting) => posting.slug === input.postingId
      );

      if (item === undefined) {
        return yield* internshipNotFoundError("posting_not_found");
      }

      yield* repository.addBookmark({
        postingId: input.postingId,
        studentId: input.actor.userId,
      });

      return {
        available: true,
        companyName: item.company.name,
        postingId: item.slug,
        saved: true,
        title: item.title,
      } satisfies BookmarkMutationResult;
    }

    const records = yield* repository.listBookmarkRecords({
      now,
      userId: input.actor.userId,
    });

    const record = records.find((row) => row.postingSlug === input.postingId);

    yield* repository.removeBookmark({
      postingId: input.postingId,
      studentId: input.actor.userId,
    });

    if (record === undefined) {
      return {
        available: true,
        companyName: null,
        postingId: input.postingId,
        saved: false,
        title: null,
      } satisfies BookmarkMutationResult;
    }

    const result = bookmarkResultOf(record, philippineDateKey(now));

    return { ...result, saved: false } satisfies BookmarkMutationResult;
  }
);

export const listSavedSearches = Effect.fn("internships.listSavedSearches")(
  function* listSavedSearches(input: { actor: Actor }) {
    yield* requireStudent(input.actor);
    yield* authorizeInternship({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetType: "posting",
    });
    const repository = yield* InternshipsRepository;

    const records = yield* repository.listSavedSearches({
      studentId: input.actor.userId,
    });

    return records.map(toSavedSearchView);
  }
);

const validName = (name: string) => {
  const decoded = Schema.decodeOption(savedSearchNameSchema)(name);

  if (Option.isNone(decoded)) {
    return null;
  }

  return decoded.value;
};

export const createSavedSearch = Effect.fn("internships.createSavedSearch")(
  function* createSavedSearch(input: {
    actor: Actor;
    criteria: DiscoveryCriteria;
    name: string;
  }) {
    yield* requireStudent(input.actor);
    yield* authorizeInternship({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetType: "posting",
    });
    const name = validName(input.name);

    if (name === null) {
      return yield* internshipValidationError(
        "enter_a_search_name_with_100_characters_or_fewer"
      );
    }

    const repository = yield* InternshipsRepository;

    const record = yield* repository.createSavedSearch({
      filters: normalizeSavedSearchCriteria(input.criteria),
      name,
      studentId: input.actor.userId,
    });

    return toSavedSearchView(record);
  }
);

export const updateSavedSearch = Effect.fn("internships.updateSavedSearch")(
  function* updateSavedSearch(input: {
    actor: Actor;
    criteria: DiscoveryCriteria;
    name: string;
    savedSearchId: string;
  }) {
    yield* requireStudent(input.actor);
    yield* authorizeInternship({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetType: "posting",
    });
    const name = validName(input.name);

    if (name === null) {
      return yield* internshipValidationError(
        "enter_a_search_name_with_100_characters_or_fewer"
      );
    }

    const repository = yield* InternshipsRepository;

    const record = yield* repository.updateSavedSearch({
      filters: normalizeSavedSearchCriteria(input.criteria),
      key: input.savedSearchId,
      name,
      studentId: input.actor.userId,
    });

    return toSavedSearchView(record);
  }
);

export const renameSavedSearch = Effect.fn("internships.renameSavedSearch")(
  function* renameSavedSearch(input: {
    actor: Actor;
    name: string;
    savedSearchId: string;
  }) {
    yield* requireStudent(input.actor);
    yield* authorizeInternship({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetType: "posting",
    });
    const name = validName(input.name);

    if (name === null) {
      return yield* internshipValidationError(
        "enter_a_search_name_with_100_characters_or_fewer"
      );
    }

    const repository = yield* InternshipsRepository;

    const records = yield* repository.listSavedSearches({
      studentId: input.actor.userId,
    });

    const existing = records.find((row) => row.key === input.savedSearchId);

    if (existing === undefined) {
      return yield* internshipNotFoundError("saved_search_not_found");
    }

    const record = yield* repository.updateSavedSearch({
      filters: existing.filters,
      key: input.savedSearchId,
      name,
      studentId: input.actor.userId,
    });

    return {
      previousName: toSavedSearchView(existing).name,
      search: toSavedSearchView(record),
    } satisfies SavedSearchRenameResult;
  }
);

export const deleteSavedSearch = Effect.fn("internships.deleteSavedSearch")(
  function* deleteSavedSearch(input: { actor: Actor; savedSearchId: string }) {
    yield* requireStudent(input.actor);
    yield* authorizeInternship({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetType: "posting",
    });
    const repository = yield* InternshipsRepository;

    const records = yield* repository.listSavedSearches({
      studentId: input.actor.userId,
    });

    const existing = records.find((row) => row.key === input.savedSearchId);

    if (existing === undefined) {
      return yield* internshipNotFoundError("saved_search_not_found");
    }

    const deleted = yield* repository.deleteSavedSearch({
      key: input.savedSearchId,
      studentId: input.actor.userId,
    });

    if (!deleted) {
      return yield* internshipNotFoundError("saved_search_not_found");
    }

    return {
      name: toSavedSearchView(existing).name,
    } satisfies DeletedSavedSearch;
  }
);
