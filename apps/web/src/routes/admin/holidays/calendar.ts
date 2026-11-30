import type { AddHolidayPayload } from "@catalyst-v2/core/academics/contract";

import type { HolidayUndo } from "./undo.js";

export interface HolidayDate {
  date: string;
  id: string;
  name: string;
}

export interface HolidayCalendar {
  holidays: HolidayDate[];
  schoolDays: number;
}

export interface HolidayOutcome {
  status: "changed" | "unchanged";
  holiday: HolidayUndo;
}

export interface HolidayFailure {
  error: string;
  values?: AddHolidayPayload;
  errors?: Partial<Record<keyof AddHolidayPayload, string[]>>;
}

export type HolidayAction =
  | { action: "add" | "undoRemove"; values: AddHolidayPayload }
  | { action: "remove" | "undoAdd"; values: { id: string } };
