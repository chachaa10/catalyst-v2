import { Data } from "effect";

export type OjtRecordsForbiddenReason =
  | "action_not_allowed"
  | "ojt_records_student_only"
  | "weekly_reports_student_only";

export class OjtRecordsForbiddenError extends Data.TaggedError(
  "OjtRecordsForbiddenError"
)<{
  readonly reason: OjtRecordsForbiddenReason;
  readonly transient: false;
}> {}

export const ojtRecordsForbiddenError = (reason: OjtRecordsForbiddenReason) =>
  new OjtRecordsForbiddenError({ reason, transient: false });
