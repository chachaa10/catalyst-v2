export type HolidayUndoKind = "added" | "removed";

export interface HolidayUndo {
  date: string;
  id: string;
  kind: HolidayUndoKind;
  name: string;
  termId: string;
}

export interface HolidayActionOutcome {
  error: string | null;
  undo: HolidayUndo | null;
}
