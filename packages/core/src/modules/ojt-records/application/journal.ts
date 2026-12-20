import { authorize } from "@core/modules/identity/identity.public";
import { journalProblems } from "@core/modules/ojt-records/domain/journal-entry";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import type { AppError } from "@core/shared/errors";
import { DateTime, Effect, Option } from "effect";

import { RecordsWorkflowRepository } from "./ports/records-workflow-repository";

const toJournalDate = (value: string) => {
  const parsed = DateTime.make(value);

  return Option.isNone(parsed)
    ? new Date(Number.NaN)
    : DateTime.toDate(parsed.value);
};

export const listJournal = Effect.fn("ojt-records.listJournal")(
  function* listJournal(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "journal",
      targetType: "journal_entry",
    });
    const repository = yield* RecordsWorkflowRepository;

    return yield* repository.listJournal({ actorId: input.actor.userId });
  }
);

export const saveJournalEntry = Effect.fn("ojt-records.saveJournalEntry")(
  function* saveJournalEntry(input: {
    actor: Actor;
    body: string;
    entryDate: string;
    entryId?: string | null;
  }) {
    yield* authorize({
      action:
        input.entryId !== undefined && input.entryId !== ""
          ? "update"
          : "create",
      actor: input.actor,
      resource: "journal",
      targetId: input.entryId ?? null,
      targetType: "journal_entry",
    });
    const entryDate = toJournalDate(input.entryDate);

    const [firstProblem] = journalProblems({
      body: input.body,
      entryDate,
    });

    if (firstProblem !== undefined) {
      const failure: AppError = validationError(firstProblem);

      return yield* failure;
    }

    const repository = yield* RecordsWorkflowRepository;

    return yield* repository.saveJournalEntry({
      actorId: input.actor.userId,
      body: input.body.trim(),
      entryDate: entryDate.toISOString(),
      entryId: input.entryId ?? null,
    });
  }
);

export const deleteJournalEntry = Effect.fn("ojt-records.deleteJournalEntry")(
  function* deleteJournalEntry(input: { actor: Actor; entryId: string }) {
    yield* authorize({
      action: "delete",
      actor: input.actor,
      resource: "journal",
      targetId: input.entryId,
      targetType: "journal_entry",
    });
    const repository = yield* RecordsWorkflowRepository;

    return yield* repository.deleteJournalEntry({
      actorId: input.actor.userId,
      entryId: input.entryId,
    });
  }
);
