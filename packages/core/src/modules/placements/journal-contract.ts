import { journalBodyMaxLength } from "./domain/lcc-workflow";
import { Effect, Schema } from "effect";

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
	entryId: Schema.optional(Schema.String.pipe(Schema.check(Schema.isTrimmed()))),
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
