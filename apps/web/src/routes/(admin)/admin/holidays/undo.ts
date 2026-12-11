export type HolidayUndoKind = "added" | "removed";

export interface HolidayUndo {
  date: string;
  id: string;
  kind: HolidayUndoKind;
  name: string;
  termId: string;
}
