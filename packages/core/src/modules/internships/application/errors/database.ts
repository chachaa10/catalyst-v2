import { Data } from "effect";

export type InternshipDatabaseReason =
  | "authorize"
  | "could_not_archive_the_posting"
  | "could_not_close_the_posting"
  | "could_not_create_the_posting"
  | "could_not_delete_the_search"
  | "could_not_publish_the_posting"
  | "could_not_read_the_companies"
  | "could_not_read_the_company"
  | "could_not_read_the_internship_postings"
  | "could_not_read_the_matching_settings"
  | "could_not_read_the_posting"
  | "could_not_read_the_postings"
  | "could_not_read_the_programs"
  | "could_not_read_your_profile_details"
  | "could_not_read_your_saved_bookmarks"
  | "could_not_read_your_saved_searches"
  | "could_not_remove_the_bookmark"
  | "could_not_request_posting_republish"
  | "could_not_reopen_the_posting"
  | "could_not_review_posting_republish"
  | "could_not_save_the_bookmark"
  | "could_not_save_the_posting"
  | "could_not_save_the_search"
  | "could_not_take_down_the_posting"
  | "could_not_update_the_search"
  | "read_clearance";

export class InternshipDatabaseError extends Data.TaggedError(
  "InternshipDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: InternshipDatabaseReason;
  readonly transient: true;
}> {}

export const internshipDatabaseError = (
  reason: InternshipDatabaseReason,
  cause?: unknown
) => new InternshipDatabaseError({ cause, reason, transient: true });
