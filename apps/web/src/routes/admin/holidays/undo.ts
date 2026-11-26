/**
 * The data that the undo bar needs to reverse one holiday action (ADM-AF-011,
 * ADM-AF-012). The server sends it after a write, so the bar holds the values
 * of a removed date without a second read.
 */
export type HolidayUndoKind = "added" | "removed";

export interface HolidayUndo {
  /** The calendar day key, for example `2026-01-05`. */
  date: string;
  id: string;
  kind: HolidayUndoKind;
  name: string;
  termId: string;
}

/** The payload that one holiday action returns, for the page and the region. */
export interface HolidayActionOutcome {
  error: string | null;
  undo: HolidayUndo | null;
}
