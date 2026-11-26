import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { journalProblems } from "../domain/lcc-workflow";
import { PlacementWorkflowRepository } from "./ports/placement-workflow-repository";

/**
 * The journal is private.
 * Only the student reads it. The adviser holds no journal grant at all.
 */
export const listJournal = Effect.fn("placements.listJournal")(
  function* listJournal(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "journal",
      targetType: "journal_entry",
    });
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.listJournal({ actorId: input.actor.userId });
  }
);

export const saveJournalEntry = Effect.fn("placements.saveJournalEntry")(
  function* saveJournalEntry(input: {
    actor: Actor;
    body: string;
    entryDate: string;
    entryId?: string | null;
  }) {
    yield* authorize({
      action: input.entryId ? "update" : "create",
      actor: input.actor,
      resource: "journal",
      targetId: input.entryId ?? null,
      targetType: "journal_entry",
    });
    const entryDate = new Date(input.entryDate);
    const [firstProblem] = journalProblems({
      body: input.body,
      entryDate,
    });
    if (firstProblem) {
      return yield* validationError(firstProblem);
    }
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.saveJournalEntry({
      actorId: input.actor.userId,
      body: input.body.trim(),
      entryDate: entryDate.toISOString(),
      entryId: input.entryId ?? null,
    });
  }
);

export const deleteJournalEntry = Effect.fn("placements.deleteJournalEntry")(
  function* deleteJournalEntry(input: { actor: Actor; entryId: string }) {
    yield* authorize({
      action: "delete",
      actor: input.actor,
      resource: "journal",
      targetId: input.entryId,
      targetType: "journal_entry",
    });
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.deleteJournalEntry({
      actorId: input.actor.userId,
      entryId: input.entryId,
    });
  }
);
