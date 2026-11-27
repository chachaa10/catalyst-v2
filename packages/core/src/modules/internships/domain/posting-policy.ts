/**
 * The posting keeps its rules in one place.
 * An employer edits a posting only before the first application. A published
 * posting takes applications until its deadline. A closed term takes no new
 * posting or application.
 */
export const postingStatuses = ["draft", "published", "closed"] as const;

export type PostingStatus = (typeof postingStatuses)[number];

export const workModes = ["onsite", "remote", "hybrid"] as const;

export type WorkMode = (typeof workModes)[number];

export const postingTitleMinLength = 3;
export const postingDescriptionMinLength = 20;
export const postingSlotLimit = 500;

/** The facts that a posting action reads. */
export interface PostingFacts {
  /** All applications, in any state. */
  applicationCount: number;
  applicationDeadline: Date;
  /** The company that owns the posting. */
  companyId: string;
  filledSlots: number;
  slots: number;
  status: PostingStatus;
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

/** The employer edits a posting before the first application (BR-071). */
export const canEditPosting = (facts: PostingFacts): boolean =>
  facts.status !== "closed" && facts.applicationCount === 0;

/**
 * The blocks that stop a publication, in the order the publish rule reads them.
 * A screen names the one block, so the employer knows what to change.
 */
export const publishBlockCodes = [
  "not_a_draft",
  "term_not_active",
  "deadline_passed",
  "free_slot_missing",
] as const;

export type PublishBlockCode = (typeof publishBlockCodes)[number];

/** The words for one block. The screen reuses them, so no screen invents one. */
export const publishBlockMessages: Record<PublishBlockCode, string> = {
  deadline_passed: "The deadline has passed.",
  free_slot_missing: "The posting holds no free slot.",
  not_a_draft: "The posting is not a draft.",
  term_not_active: "The term takes no new posting.",
};

/** One named block. The message is the same text that a failed publish returns. */
export interface PublishBlock {
  code: PublishBlockCode;
  message: string;
}

const publishBlockCodeOf = (
  facts: PostingFacts,
  now: Date
): PublishBlockCode | null => {
  if (facts.status !== "draft") {
    return "not_a_draft";
  }
  if (facts.termState !== "active") {
    return "term_not_active";
  }
  if (facts.applicationDeadline.getTime() <= now.getTime()) {
    return "deadline_passed";
  }
  if (facts.filledSlots >= facts.slots) {
    return "free_slot_missing";
  }
  return null;
};

/** The exact block, or null when the posting may publish. */
export const publishBlockOf = (
  facts: PostingFacts,
  now: Date
): PublishBlock | null => {
  const code = publishBlockCodeOf(facts, now);
  return code === null ? null : { code, message: publishBlockMessages[code] };
};

/** A publication needs an active term, a future deadline, and a free slot. */
export const canPublishPosting = (facts: PostingFacts, now: Date): boolean =>
  publishBlockCodeOf(facts, now) === null;

export const canClosePosting = (facts: PostingFacts): boolean =>
  facts.status === "published";

/** A closed posting reopens before its deadline while the term is active. */
export const canReopenPosting = (facts: PostingFacts, now: Date): boolean =>
  facts.status === "closed" &&
  facts.termState === "active" &&
  facts.applicationDeadline.getTime() > now.getTime();

/**
 * The application gate.
 * A student applies to a published posting of an active term before the
 * deadline while a slot is free.
 */
export const postingAcceptance = (
  facts: PostingFacts,
  now: Date
): { allowed: boolean; reason: string | null } => {
  if (facts.status !== "published") {
    return { allowed: false, reason: "The posting is not open." };
  }
  if (facts.termState !== "active") {
    return { allowed: false, reason: "The term takes no new application." };
  }
  if (facts.applicationDeadline.getTime() < now.getTime()) {
    return { allowed: false, reason: "The deadline has passed." };
  }
  if (facts.filledSlots >= facts.slots) {
    return { allowed: false, reason: "The posting holds no free slot." };
  }
  return { allowed: true, reason: null };
};

/** A filled posting never holds more filled slots than slots. */
export const slotsStayWithinLimit = (facts: PostingFacts): boolean =>
  facts.filledSlots <= facts.slots;

const textLength = (value: string) => value.trim().length;

/** The field errors for a create or an update. The first one is the message. */
export const postingFieldErrors = (input: PostingFields): string[] => {
  const errors: string[] = [];
  if (textLength(input.title) < postingTitleMinLength) {
    errors.push(`The title needs ${postingTitleMinLength} characters or more.`);
  }
  if (textLength(input.description) < postingDescriptionMinLength) {
    errors.push(
      `The description needs ${postingDescriptionMinLength} characters or more.`
    );
  }
  if (textLength(input.location) === 0) {
    errors.push("Enter the work location.");
  }
  if (!Number.isInteger(input.slots) || input.slots < 1) {
    errors.push("Enter one slot or more.");
  }
  if (input.slots > postingSlotLimit) {
    errors.push(`Enter ${postingSlotLimit} slots or fewer.`);
  }
  if (input.endsAt.getTime() <= input.startsAt.getTime()) {
    errors.push("The end date must follow the start date.");
  }
  if (input.applicationDeadline.getTime() > input.startsAt.getTime()) {
    errors.push("The deadline must fall before the start date.");
  }
  return errors;
};
