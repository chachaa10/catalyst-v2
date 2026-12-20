import { Data } from "effect";

export type PlacementNotFoundReason =
  | "announcement"
  | "announcement_file"
  | "application"
  | "clearance_folder"
  | "file"
  | "no_section_course"
  | "notice"
  | "placement"
  | "registration_request"
  | "section_course"
  | "student_account"
  | "student_no_placement"
  | "submission"
  | "template"
  | "weekly_report";

export class PlacementNotFoundError extends Data.TaggedError(
  "PlacementNotFoundError"
)<{
  readonly reason: PlacementNotFoundReason;
  readonly transient: false;
}> {}

export const placementNotFoundError = (reason: PlacementNotFoundReason) =>
  new PlacementNotFoundError({ reason, transient: false });
