import { journalProblemReasons } from "@core/modules/ojt-records/domain/journal-entry";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Option } from "effect";

import { recordOjtAudits } from "./ojt-event-recording";
import { authorizeOjtRecords as authorize } from "./ojt-records-authorize";
import { ojtRecordsValidationError } from "./ojt-records-errors";
import { RecordsWorkflowRepository } from "./ports/records-workflow-repository";
import { inOjtRecordsTransaction } from "./transaction";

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

    const problems = journalProblemReasons({
      body: input.body,
      entryDate,
    });

    if (problems.length > 0) {
      return yield* ojtRecordsValidationError("journal_entry_invalid", {
        issues: problems,
      });
    }

    const repository = yield* RecordsWorkflowRepository;

    return yield* inOjtRecordsTransaction(
      "save_note",
      repository.saveJournalEntry({
        actorId: input.actor.userId,
        body: input.body.trim(),
        entryDate: entryDate.toISOString(),
        entryId: input.entryId ?? null,
      })
    );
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

    return yield* inOjtRecordsTransaction(
      "delete_note",
      Effect.gen(function* deleteJournalEntryTransaction() {
        const outcome = yield* repository.deleteJournalEntry({
          actorId: input.actor.userId,
          entryId: input.entryId,
        });

        yield* recordOjtAudits(outcome.auditEvents, "delete_note");

        return { id: outcome.id };
      })
    );
  }
);
