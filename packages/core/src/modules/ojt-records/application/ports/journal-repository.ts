import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

import type { OjtRecordsError } from "../ojt-records-errors";

export interface JournalPlacementView {
  adviserName: string | null;
  companyName: string;
  id: string;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  positionTitle: string;
  schedule: string | null;
  slug: string;
  status: string;
}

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

export interface JournalSaveResult {
  created: boolean;
  entry: JournalEntryRow;
  previousBody: string | null;
}

export interface JournalDeleteResult {
  entryDate: string;
  id: string;
}

export interface JournalRepositoryContract {
  readonly deleteEntry: (input: {
    actorId: string;
    entryId: string;
  }) => Effect.Effect<JournalDeleteResult, OjtRecordsError, TransactionService>;
  readonly readWorkspace: (input: {
    actorId: string;
  }) => Effect.Effect<
    JournalWorkspaceRead,
    OjtRecordsError,
    TransactionService
  >;
  readonly saveEntry: (input: {
    actorId: string;
    body: string;
    entryDate: string;
    entryId: string | null;
  }) => Effect.Effect<JournalSaveResult, OjtRecordsError, TransactionService>;
}

export class JournalRepository extends Context.Service<
  JournalRepository,
  JournalRepositoryContract
>()("catalyst-v2/ojt-records/JournalRepository") {}
