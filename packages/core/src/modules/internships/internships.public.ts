export {
  createSavedSearch,
  defaultDiscoveryCriteria,
  deleteSavedSearch,
  discoverPostings,
  getDiscoveryPosting,
  getVerifiedCompanyProfile,
  listSavedBookmarks,
  listSavedSearches,
  listVerifiedCompanies,
  renameSavedSearch,
  setPostingBookmark,
  updateSavedSearch,
} from "./application/discovery";
export {
  closePosting,
  createPosting,
  getPosting,
  listPostingPrograms,
  listPostings,
  publishPosting,
  reopenPosting,
  updatePosting,
} from "./application/postings";

export { InternshipsRepository } from "./application/ports/internships-repository";

export type {
  InternshipsRepositoryContract,
  PostingWriteInput,
  PostingsQuery,
  ProgramOption,
} from "./application/ports/internships-repository";

export type { PostingDetail, PostingInput, PostingRow } from "./domain/posting";

export type {
  PostingFacts,
  PostingStatus,
  PublishBlock,
  PublishBlockCode,
  WorkMode,
} from "./domain/posting-policy";

export {
  canClosePosting,
  canEditPosting,
  canPublishPosting,
  canReopenPosting,
  postingAcceptance,
  postingDescriptionMinLength,
  postingFieldErrors,
  postingSlotLimit,
  postingStatuses,
  postingTitleMinLength,
  publishBlockCodes,
  publishBlockMessages,
  publishBlockOf,
  slotsStayWithinLimit,
  workModes,
} from "./domain/posting-policy";

export {
  closePostingSchema,
  postingFormSchema,
  postingIdSchema,
  postingListQuerySchema,
  postingStatusSchema,
  workModeSchema,
} from "./internships.contract";

export type {
  ClosePostingPayload,
  PostingFormPayload,
  PostingListQuery,
} from "./internships.contract";

export type {
  BookmarkAvailabilityState,
  BookmarkMutationResult,
  BookmarkRecord,
  ClosingFilter,
  CompanyDirectoryItem,
  CompanyDirectoryQuery,
  CompanyDirectoryResult,
  CompanyProfileView,
  CompanyPublicInfo,
  DeletedSavedSearch,
  DiscoveredPosting,
  DiscoveryCriteria,
  DiscoveryDocuments,
  DiscoveryFacets,
  DiscoveryMatchWeights,
  DiscoveryPostingRecord,
  DiscoveryPostingTab,
  DiscoveryProfile,
  DiscoveryQuery,
  DiscoveryResult,
  DiscoverySort,
  DiscoveryTab,
  DocumentRequirement,
  EligibilityProblem,
  EligibilityProblemCode,
  PostingEligibility,
  PostingMatching,
  SavedBookmarksResult,
  SavedSearchRecord,
  SavedSearchRenameResult,
  SavedSearchView,
  ScheduleCategory,
  UnavailableBookmark,
} from "./domain/discovery";

export {
  allowanceFilters,
  bookmarkReasonLabel,
  closingFilters,
  discoveryDocuments,
  discoveryMatchWeights,
  discoveryPageSize,
  eligibilityFilters,
  scheduleCategories,
  scheduleCategoryLabels,
  scheduleFilters,
} from "./domain/discovery";

export {
  bookmarkToggleFormSchema,
  dateInputOrEmptySchema,
  dateInputSchema,
  deleteSavedSearchFormSchema,
  discoveryCriteriaSchema,
  discoveryQuerySchema,
  postingSlugSchema,
  removeBookmarkFormSchema,
  renameSavedSearchFormSchema,
  savedSearchKeySchema,
  savedSearchNameSchema,
  saveSearchFormSchema,
  updateSavedSearchFormSchema,
} from "./discovery.contract";

export type {
  BookmarkToggleFormPayload,
  DeleteSavedSearchFormPayload,
  DiscoveryCriteriaPayload,
  DiscoveryQueryPayload,
  RemoveBookmarkFormPayload,
  RenameSavedSearchFormPayload,
  SaveSearchFormPayload,
  UpdateSavedSearchFormPayload,
} from "./discovery.contract";
