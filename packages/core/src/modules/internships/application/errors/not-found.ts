import { Data } from "effect";

export type InternshipNotFoundReason =
  | "company_not_found"
  | "posting_not_found"
  | "saved_search_not_found";

export class InternshipNotFoundError extends Data.TaggedError(
  "InternshipNotFoundError"
)<{
  readonly reason: InternshipNotFoundReason;
  readonly transient: false;
}> {}

export const internshipNotFoundError = (reason: InternshipNotFoundReason) =>
  new InternshipNotFoundError({ reason, transient: false });
