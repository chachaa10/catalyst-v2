export const postingStatuses = ["draft", "published", "closed"] as const;

export type PostingStatus = (typeof postingStatuses)[number];

export const workModes = ["onsite", "remote", "hybrid"] as const;

export type WorkMode = (typeof workModes)[number];

export const postingTitleMinLength = 3;
export const postingDescriptionMinLength = 20;
export const postingSlotLimit = 500;

export interface PostingFacts {
  applicationCount: number;
  applicationDeadline: Date;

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

export const canEditPosting = (facts: PostingFacts) =>
  facts.status !== "closed" && facts.applicationCount === 0;

export const publishBlockCodes = [
  "not_a_draft",
  "term_not_active",
  "deadline_passed",
  "free_slot_missing",
] as const;

export type PublishBlockCode = (typeof publishBlockCodes)[number];

export const publishBlockMessages: Record<PublishBlockCode, string> = {
  deadline_passed: "The deadline has passed.",
  free_slot_missing: "The posting holds no free slot.",
  not_a_draft: "The posting is not a draft.",
  term_not_active: "The term takes no new posting.",
};

export interface PublishBlock {
  code: PublishBlockCode;
  message: string;
}

const publishBlockCodeOf = (facts: PostingFacts, now: Date) => {
  if (facts.status !== "draft") {
    return "not_a_draft" satisfies PublishBlockCode;
  }

  if (facts.termState !== "active") {
    return "term_not_active" satisfies PublishBlockCode;
  }

  if (facts.applicationDeadline.getTime() <= now.getTime()) {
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
  facts.status === "published";

export const canReopenPosting = (facts: PostingFacts, now: Date) =>
  facts.status === "closed" &&
  facts.termState === "active" &&
  facts.applicationDeadline.getTime() > now.getTime();

export interface PostingAcceptance {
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

export const postingFieldErrors = (input: PostingFields) => {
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

  return errors satisfies string[];
};
