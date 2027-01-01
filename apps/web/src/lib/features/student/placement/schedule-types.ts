import type {
  ScheduleItem,
  StudentScheduleView,
} from "@catalyst-v2/core/placements";

export type SchedulePageKind =
  | "placement_start"
  | "placement_end"
  | "requirement_deadline"
  | "weekly_report"
  | "offer_deadline"
  | "next_step";

export type SchedulePageItem = Omit<ScheduleItem, "kind"> & {
  kind: SchedulePageKind;
};

export type SchedulePagePlacement = NonNullable<
  StudentScheduleView["placement"]
>;

export type SchedulePageView = Omit<
  StudentScheduleView,
  "items" | "placement"
> & {
  items: SchedulePageItem[];
  placement: SchedulePagePlacement | null;
};
