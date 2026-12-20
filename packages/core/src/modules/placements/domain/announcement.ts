export const announcementTitleMinLength = 3;
export const announcementTitleMaxLength = 120;
export const announcementBodyMinLength = 10;
export const announcementBodyMaxLength = 2000;
export const announcementReasonMinLength = 5;
export const announcementReasonMaxLength = 500;

export const announcementStatuses = ["posted", "removed", "expired"] as const;

export type AnnouncementStatus = (typeof announcementStatuses)[number];

export interface AnnouncementFields {
  body: string;
  endsAt: Date | null;
  title: string;
}

export const announcementEndsAtProblem = (endsAt: Date | null, now: Date) =>
  endsAt !== null && endsAt.getTime() <= now.getTime()
    ? "Enter an end time after the posting time."
    : null;

export const announcementUpdateFields = ["title", "body", "endsAt"] as const;

export type AnnouncementUpdateField = (typeof announcementUpdateFields)[number];

export const announcementProblems = (
  input: AnnouncementFields,
  now: Date = new Date()
) => {
  const problems: string[] = [];
  const title = input.title.trim();
  const body = input.body.trim();

  if (title.length < announcementTitleMinLength) {
    problems.push(
      `Write a title with ${announcementTitleMinLength} characters or more.`
    );
  }

  if (title.length > announcementTitleMaxLength) {
    problems.push(
      `Keep the title to ${announcementTitleMaxLength} characters.`
    );
  }

  if (body.length < announcementBodyMinLength) {
    problems.push(
      `Write the notice with ${announcementBodyMinLength} characters or more.`
    );
  }

  if (body.length > announcementBodyMaxLength) {
    problems.push(
      `Keep the notice to ${announcementBodyMaxLength} characters.`
    );
  }

  if (input.endsAt !== null && Number.isNaN(input.endsAt.getTime())) {
    problems.push("Enter a valid end date.");
  }

  const endsAtProblem = announcementEndsAtProblem(input.endsAt, now);

  if (endsAtProblem !== null) {
    problems.push(endsAtProblem);
  }

  return problems;
};

export const announcementReasonProblem = (reason: string) => {
  const text = reason.trim();

  if (text.length < announcementReasonMinLength) {
    return `Write a reason with ${announcementReasonMinLength} characters or more.`;
  }

  if (text.length > announcementReasonMaxLength) {
    return `Keep the reason to ${announcementReasonMaxLength} characters.`;
  }

  return null;
};

export const announcementIsVisible = (
  input: { endsAt: Date | null; status: AnnouncementStatus },
  now: Date
) =>
  input.status === "posted" &&
  (input.endsAt === null || input.endsAt.getTime() > now.getTime());

export interface AnnouncementRow {
  adviserName: string;
  body: string;
  endsAt: string | null;
  id: string;
  postedAt: string;
  removedAt: string | null;
  requiresAcknowledgment: boolean;
  sectionCourseCode: string;
  sectionCourseId: string;
  status: AnnouncementStatus;
  title: string;
}

export type AnnouncementProblemReason =
  | "announcement_title_too_short"
  | "announcement_title_too_long"
  | "announcement_body_too_short"
  | "announcement_body_too_long"
  | "announcement_ends_at_invalid"
  | "announcement_ends_at_not_after_now";

export interface AnnouncementProblem {
  readonly field: "body" | "endsAt" | "title";
  readonly reason: AnnouncementProblemReason;
}

export const announcementProblemReasons = (
  input: AnnouncementFields,
  now: Date = new Date()
): AnnouncementProblem[] => {
  const problems: AnnouncementProblem[] = [];
  const title = input.title.trim();
  const body = input.body.trim();

  if (title.length < announcementTitleMinLength) {
    problems.push({ field: "title", reason: "announcement_title_too_short" });
  }

  if (title.length > announcementTitleMaxLength) {
    problems.push({ field: "title", reason: "announcement_title_too_long" });
  }

  if (body.length < announcementBodyMinLength) {
    problems.push({ field: "body", reason: "announcement_body_too_short" });
  }

  if (body.length > announcementBodyMaxLength) {
    problems.push({ field: "body", reason: "announcement_body_too_long" });
  }

  if (input.endsAt !== null && Number.isNaN(input.endsAt.getTime())) {
    problems.push({ field: "endsAt", reason: "announcement_ends_at_invalid" });
  }

  if (
    input.endsAt !== null &&
    !Number.isNaN(input.endsAt.getTime()) &&
    input.endsAt.getTime() <= now.getTime()
  ) {
    problems.push({
      field: "endsAt",
      reason: "announcement_ends_at_not_after_now",
    });
  }

  return problems;
};

export const announcementReasonProblemReason = (
  reason: string
): "reason_too_long" | "reason_too_short" | null => {
  const text = reason.trim();

  if (text.length < announcementReasonMinLength) {
    return "reason_too_short";
  }

  if (text.length > announcementReasonMaxLength) {
    return "reason_too_long";
  }

  return null;
};
