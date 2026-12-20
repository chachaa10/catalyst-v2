import { Data } from "effect";

export type PlacementForbiddenReason =
  | "action_not_allowed"
  | "adviser_detail_adviser_only"
  | "adviser_list_adviser_only"
  | "announcement_student_only"
  | "external_registration_student_only"
  | "notice_adviser_only"
  | "publish_adviser_only"
  | "queue_adviser_only"
  | "report_history_role_account"
  | "revision_history_role_account"
  | "reviewer_handover_admin_only"
  | "section_board_student_only"
  | "section_context_role_account"
  | "section_course_other_adviser"
  | "student_placement_read_student_only"
  | "student_placement_student_only"
  | "student_schedule_student_only"
  | "templates_role_account"
  | "week_list_role_account"
  | "week_read_role_account";

export class PlacementForbiddenError extends Data.TaggedError(
  "PlacementForbiddenError"
)<{
  readonly reason: PlacementForbiddenReason;
  readonly transient: false;
}> {}

export const placementForbiddenError = (reason: PlacementForbiddenReason) =>
  new PlacementForbiddenError({ reason, transient: false });
