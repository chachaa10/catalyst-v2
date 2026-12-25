export const postingStatuses = ["draft", "published", "closed"] as const;

export type PostingStatus = (typeof postingStatuses)[number];

export const postingStatusLabels: Record<PostingStatus, string> = {
  closed: "Closed",
  draft: "Draft",
  published: "Published",
};

export const postingTakedownCategories = [
  "misleading_information",
  "inappropriate_content",
  "unauthorized_fees",
  "fraudulent_recruitment",
  "duplicate_or_spam",
  "ineligible_duties",
  "school_policy_violation",
  "other",
] as const;

export type PostingTakedownCategory =
  (typeof postingTakedownCategories)[number];

export const postingTakedownCategoryLabels: Record<
  PostingTakedownCategory,
  string
> = {
  duplicate_or_spam: "Duplicate or spam posting",
  fraudulent_recruitment: "Fraudulent recruitment",
  inappropriate_content: "Inappropriate content",
  ineligible_duties: "Ineligible duties",
  misleading_information: "Misleading information",
  other: "Other",
  school_policy_violation: "School policy violation",
  unauthorized_fees: "Unauthorized fees",
};

export const isPostingTakedownCategory = (
  value: string
): value is PostingTakedownCategory =>
  postingTakedownCategories.some((category) => category === value);

export const postingTakedownStatuses = [
  "taken_down",
  "pending_review",
  "returned",
  "approved",
  "cleared",
] as const;

export type PostingTakedownStatus = (typeof postingTakedownStatuses)[number];

export const isPostingTakedownStatus = (
  value: string
): value is PostingTakedownStatus =>
  postingTakedownStatuses.some((status) => status === value);

export const postingTakedownStatusLabels: Record<
  PostingTakedownStatus,
  string
> = {
  approved: "Approved for republication",
  cleared: "Cleared",
  pending_review: "Awaiting Auditor review",
  returned: "Returned for correction",
  taken_down: "Taken down",
};

export const postingTakedownExplanationMinLength = 5;
export const postingTakedownExplanationMaxLength = 2000;
export const postingReviewNoteMaxLength = 2000;

export const activePostingTakedownStatuses = [
  "taken_down",
  "pending_review",
  "returned",
] as const;

export const isPostingTakedownActive = (status: string | null | undefined) =>
  status === "taken_down" ||
  status === "pending_review" ||
  status === "returned";

export const workModes = ["onsite"] as const;

export type WorkMode = (typeof workModes)[number];

export const postingTitleMinLength = 3;
export const postingDescriptionMinLength = 20;
export const postingSlotLimit = 500;

export interface PostingFacts {
  applicationCount: number;
  applicationDeadline: Date;

  companyId: string;
  companyVacant?: boolean;
  filledSlots: number;
  slots: number;
  status: PostingStatus;
  takedownStatus?: PostingTakedownStatus | null;
  termState: "planned" | "active" | "closed";
}

export interface PostingFields {
  applicationDeadline: Date;
  description: string;
  endsAt: Date;
  location: string;
  slots: number;
  startsAt: Date;
  title: string;
  workMode: WorkMode;
}

export const canEditPosting = (facts: PostingFacts) =>
  facts.takedownStatus === "taken_down" ||
  facts.takedownStatus === "returned" ||
  (facts.status !== "closed" && facts.applicationCount === 0);

export const publishBlockCodes = [
  "not_a_draft",
  "term_not_active",
  "deadline_passed",
  "free_slot_missing",
  "takedown_review_required",
] as const;

export type PublishBlockCode = (typeof publishBlockCodes)[number];

export const publishBlockMessages: Record<PublishBlockCode, string> = {
  deadline_passed: "The deadline has passed.",
  free_slot_missing: "The posting holds no free slot.",
  not_a_draft: "The posting is not a draft.",
  takedown_review_required:
    "The posting needs Auditor review before republication.",
  term_not_active: "The term takes no new posting.",
};

export interface PublishBlock {
  code: PublishBlockCode;
  message: string;
}

const publishBlockCodeOf = (facts: PostingFacts, now: Date) => {
  if (isPostingTakedownActive(facts.takedownStatus)) {
    return "takedown_review_required" satisfies PublishBlockCode;
  }

  if (facts.status !== "draft") {
    return "not_a_draft" satisfies PublishBlockCode;
  }

  if (facts.termState !== "active") {
    return "term_not_active" satisfies PublishBlockCode;
  }

  if (facts.applicationDeadline.getTime() < now.getTime()) {
    return "deadline_passed" satisfies PublishBlockCode;
  }

  if (facts.filledSlots >= facts.slots) {
    return "free_slot_missing" satisfies PublishBlockCode;
  }

  return null;
};

export const publishBlockOf = (facts: PostingFacts, now: Date) => {
  const code = publishBlockCodeOf(facts, now);

  return code === null
    ? null
    : ({ code, message: publishBlockMessages[code] } satisfies PublishBlock);
};

export const canPublishPosting = (facts: PostingFacts, now: Date) =>
  publishBlockCodeOf(facts, now) === null;

export const canClosePosting = (facts: PostingFacts) =>
  facts.status === "published" &&
  !isPostingTakedownActive(facts.takedownStatus);

export const canReopenPosting = (facts: PostingFacts, now: Date) =>
  facts.status === "closed" &&
  !isPostingTakedownActive(facts.takedownStatus) &&
  facts.termState === "active" &&
  facts.applicationDeadline.getTime() > now.getTime();

interface PostingAcceptance {
  allowed: boolean;
  reason: string | null;
}

const acceptanceDenied = (reason: string) =>
  ({ allowed: false, reason }) satisfies PostingAcceptance;

export const postingAcceptance = (facts: PostingFacts, now: Date) => {
  if (facts.status !== "published") {
    return acceptanceDenied("The posting is not open.");
  }

  if (facts.termState !== "active") {
    return acceptanceDenied("The term takes no new application.");
  }

  if (facts.applicationDeadline.getTime() < now.getTime()) {
    return acceptanceDenied("The deadline has passed.");
  }

  if (facts.filledSlots >= facts.slots) {
    return acceptanceDenied("The posting holds no free slot.");
  }

  return { allowed: true, reason: null } satisfies PostingAcceptance;
};

export const slotsStayWithinLimit = (facts: PostingFacts) =>
  facts.filledSlots <= facts.slots;

const textLength = (value: string) => value.trim().length;

export const postingFieldProblemCodes = [
  "the_title_needs_3_characters_or_more",
  "the_description_needs_20_characters_or_more",
  "enter_the_work_location",
  "enter_one_slot_or_more",
  "enter_500_slots_or_fewer",
  "the_end_date_must_follow_the_start_date",
  "the_deadline_must_fall_before_the_start_date",
] as const;

export type PostingFieldProblemCode = (typeof postingFieldProblemCodes)[number];

const postingFieldProblemCopy: Record<PostingFieldProblemCode, string> = {
  enter_500_slots_or_fewer: `Enter ${postingSlotLimit} slots or fewer.`,
  enter_one_slot_or_more: "Enter one slot or more.",
  enter_the_work_location: "Enter the work location.",
  the_deadline_must_fall_before_the_start_date:
    "The deadline must fall before the start date.",
  the_description_needs_20_characters_or_more: `The description needs ${postingDescriptionMinLength} characters or more.`,
  the_end_date_must_follow_the_start_date:
    "The end date must follow the start date.",
  the_title_needs_3_characters_or_more: `The title needs ${postingTitleMinLength} characters or more.`,
};

export const postingFieldProblems = (input: PostingFields) => {
  const errors: PostingFieldProblemCode[] = [];

  if (textLength(input.title) < postingTitleMinLength) {
    errors.push("the_title_needs_3_characters_or_more");
  }

  if (textLength(input.description) < postingDescriptionMinLength) {
    errors.push("the_description_needs_20_characters_or_more");
  }

  if (textLength(input.location) === 0) {
    errors.push("enter_the_work_location");
  }

  if (!Number.isInteger(input.slots) || input.slots < 1) {
    errors.push("enter_one_slot_or_more");
  }

  if (input.slots > postingSlotLimit) {
    errors.push("enter_500_slots_or_fewer");
  }

  if (input.endsAt.getTime() <= input.startsAt.getTime()) {
    errors.push("the_end_date_must_follow_the_start_date");
  }

  if (input.applicationDeadline.getTime() >= input.startsAt.getTime()) {
    errors.push("the_deadline_must_fall_before_the_start_date");
  }

  return errors;
};

export const postingFieldErrors = (input: PostingFields) =>
  postingFieldProblems(input).map((code) => postingFieldProblemCopy[code]);
