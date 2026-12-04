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
