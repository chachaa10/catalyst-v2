/**
 * An adviser notice to one section course.
 * The adviser posts, edits, and removes the own notices. The assigned students
 * read them. A removal keeps the row and closes it.
 */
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

/** The end time must follow the posting time. */
export const announcementEndsAtProblem = (
  endsAt: Date | null,
  now: Date
): string | null =>
  endsAt !== null && endsAt.getTime() <= now.getTime()
    ? "Enter an end time after the posting time."
    : null;

/** The field names that an edit can change. */
export const announcementUpdateFields = ["title", "body", "endsAt"] as const;

export type AnnouncementUpdateField = (typeof announcementUpdateFields)[number];

/** The field errors for a post or an edit. The first one is the message. */
export const announcementProblems = (
  input: AnnouncementFields,
  now: Date = new Date()
): string[] => {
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
  if (input.endsAt && Number.isNaN(input.endsAt.getTime())) {
    problems.push("Enter a valid end date.");
  }
  const endsAtProblem = announcementEndsAtProblem(input.endsAt, now);
  if (endsAtProblem) {
    problems.push(endsAtProblem);
  }
  return problems;
};

export const announcementReasonProblem = (reason: string): string | null => {
  const text = reason.trim();
  if (text.length < announcementReasonMinLength) {
    return `Write a reason with ${announcementReasonMinLength} characters or more.`;
  }
  if (text.length > announcementReasonMaxLength) {
    return `Keep the reason to ${announcementReasonMaxLength} characters.`;
  }
  return null;
};

/** A notice shows while it is posted and its end time has not passed. */
export const announcementIsVisible = (
  input: { endsAt: Date | null; status: AnnouncementStatus },
  now: Date
): boolean =>
  input.status === "posted" &&
  (input.endsAt === null || input.endsAt.getTime() > now.getTime());

/** One notice as a screen row. It holds no student and no file. */
export interface AnnouncementRow {
  adviserName: string;
  body: string;
  endsAt: string | null;
  id: string;
  postedAt: string;
  removedAt: string | null;
  sectionCourseCode: string;
  sectionCourseId: string;
  status: AnnouncementStatus;
  title: string;
}
