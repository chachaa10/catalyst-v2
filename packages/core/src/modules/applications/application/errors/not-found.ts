import { Data } from "effect";

export type ApplicationNotFoundReason =
  | "application"
  | "offer"
  | "posting"
  | "document"
  | "student_account"
  | "student_profile"
  | "student_record_scope"
  | "interview"
  | "interview_reschedule_request";

export class ApplicationNotFoundError extends Data.TaggedError(
  "ApplicationNotFoundError"
)<{
  readonly reason: ApplicationNotFoundReason;
  readonly transient: false;
}> {}

export const applicationNotFoundError = (reason: ApplicationNotFoundReason) =>
  new ApplicationNotFoundError({ reason, transient: false });
