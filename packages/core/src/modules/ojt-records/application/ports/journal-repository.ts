import type { OjtRecordsError } from "@core/modules/ojt-records/application/ojt-records-errors";
import { Context } from "effect";
import type { Effect } from "effect";

import type { RecordedAuditEvents } from "./recorded-events";
import type { TimePlacementView } from "./time-record-repository";

export type JournalPlacementView = TimePlacementView;

export interface JournalEntryRow {
  body: string;
  createdAt: string;
  entryDate: string;
  id: string;
  updatedAt: string;
}

export interface JournalWorkspaceRead {
  blockedReason: string | null;
  entries: JournalEntryRow[];
  placement: JournalPlacementView | null;
}

export interface JournalSaveResult extends RecordedAuditEvents {
  created: boolean;
  entry: JournalEntryRow;
  previousBody: string | null;
}

export interface JournalDeleteResult extends RecordedAuditEvents {
  entryDate: string;
  id: string;
}

export interface JournalRepositoryContract {
  readonly deleteEntry: (input: {
    actorId: string;
    entryId: string;
  }) => Effect.Effect<JournalDeleteResult, OjtRecordsError>;
  readonly readWorkspace: (input: {
    actorId: string;
  }) => Effect.Effect<JournalWorkspaceRead, OjtRecordsError>;
  readonly saveEntry: (input: {
    actorId: string;
    body: string;
    entryDate: string;
    entryId: string | null;
  }) => Effect.Effect<JournalSaveResult, OjtRecordsError>;
}

export class JournalRepository extends Context.Service<
  JournalRepository,
  JournalRepositoryContract
>()("catalyst-v2/ojt-records/JournalRepository") {}
