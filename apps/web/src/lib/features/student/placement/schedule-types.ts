export type SchedulePageKind =
  | "placement_start"
  | "placement_end"
  | "requirement_deadline"
  | "weekly_report"
  | "offer_deadline"
  | "next_step";

export interface SchedulePageItem {
  allDay: boolean;
  at: string;
  detail: string;
  href: string;
  id: string;
  kind: SchedulePageKind;
  title: string;
}

export interface SchedulePagePlacement {
  companyName: string;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  slug: string;
}

export interface SchedulePageView {
  items: SchedulePageItem[];
  placement: SchedulePagePlacement | null;
}
