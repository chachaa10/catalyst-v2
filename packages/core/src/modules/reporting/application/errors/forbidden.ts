import { Data } from "effect";

export type ReportingForbiddenReason =
  | "action_not_allowed"
  | "the_ojt_totals_belong_to_the_admin_report";

export class ReportingForbiddenError extends Data.TaggedError(
  "ReportingForbiddenError"
)<{
  readonly reason: ReportingForbiddenReason;
  readonly transient: false;
}> {}

export const reportingForbiddenError = (reason: ReportingForbiddenReason) =>
  new ReportingForbiddenError({ reason, transient: false });
