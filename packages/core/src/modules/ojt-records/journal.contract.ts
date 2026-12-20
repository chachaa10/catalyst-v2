import { Schema } from "effect";

import { journalBodyMaxLength } from "./domain/journal-entry";

export const journalNoteSchema = Schema.Struct({
  body: Schema.String.pipe(
    Schema.check(
      Schema.isMaxLength(journalBodyMaxLength, {
        message: `Keep the journal entry to ${journalBodyMaxLength} characters or fewer.`,
      })
    )
  ),
  entryDate: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u, {
        message: "Enter a valid entry date.",
      })
    )
  ),
  entryId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed()))
  ),
});

export const journalDeleteSchema = Schema.Struct({
  entryId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  returnDate: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed()))
  ),
  returnQuery: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed()))
  ),
});

export const journalSearchSchema = Schema.Struct({
  date: Schema.optional(Schema.String.pipe(Schema.check(Schema.isTrimmed()))),
  q: Schema.optional(Schema.String.pipe(Schema.check(Schema.isTrimmed()))),
});

export type JournalNotePayload = Schema.Schema.Type<typeof journalNoteSchema>;

export type JournalDeletePayload = Schema.Schema.Type<
  typeof journalDeleteSchema
>;

export type JournalSearchPayload = Schema.Schema.Type<
  typeof journalSearchSchema
>;

export const journalEntrySchema = Schema.Struct({
  body: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(4000)
    )
  ),
  entryDate: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  entryId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed()))
  ),
});

export type JournalEntryPayload = Schema.Schema.Type<typeof journalEntrySchema>;
