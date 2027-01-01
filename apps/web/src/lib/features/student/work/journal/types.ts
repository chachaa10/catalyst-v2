import type {
  JournalEntryRow,
  JournalPlacementView,
} from "@catalyst-v2/core/ojt-records";

import type { ActionFailurePayload } from "#lib/action-payload.ts";

export type JournalEntryData = JournalEntryRow;

export type JournalPlacementData = JournalPlacementView;

export interface JournalSaveConsequence {
  changes: string[];
  characters: number;
  entryDate: string;
  entryId: string;
  mode: "created" | "unchanged" | "updated";
  text: string;
  title: string;
}

export type JournalSaveData = JournalSaveConsequence;

export interface JournalActionData extends ActionFailurePayload {
  saved?: JournalSaveData;
}
