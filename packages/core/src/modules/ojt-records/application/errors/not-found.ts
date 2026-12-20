import { Data } from "effect";

export type OjtRecordsNotFoundReason =
  | "draft"
  | "journal_entry"
  | "note"
  | "placement"
  | "placement_record"
  | "report"
  | "signed_report"
  | "submission"
  | "time_record";

export class OjtRecordsNotFoundError extends Data.TaggedError(
  "OjtRecordsNotFoundError"
)<{
  readonly reason: OjtRecordsNotFoundReason;
  readonly transient: false;
}> {}

export const ojtRecordsNotFoundError = (reason: OjtRecordsNotFoundReason) =>
  new OjtRecordsNotFoundError({ reason, transient: false });
