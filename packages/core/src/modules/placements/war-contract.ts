import { Schema } from "effect";

import { warAccomplishmentMaxLength } from "./domain/war-report";

const dateOnlyString = Schema.String.pipe(
	Schema.check(
		Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u, {
			message: "Choose a valid week date.",
		})
	)
);

export const warDayEntrySchema = Schema.Struct({
	accomplishments: Schema.String.pipe(
		Schema.check(
			Schema.isMaxLength(warAccomplishmentMaxLength, {
				message: `Keep each day's accomplishments to ${warAccomplishmentMaxLength} characters or fewer.`,
			})
		)
	),
	workDate: dateOnlyString,
});

export const warDraftFormSchema = Schema.Struct({
	days: Schema.Array(warDayEntrySchema).pipe(
		Schema.check(Schema.isMaxLength(7))
	),
	weekStart: dateOnlyString,
});

export const warSubmitFormSchema = Schema.Struct({
	acknowledgment: Schema.Boolean,
	contentHash: Schema.String.pipe(
		Schema.check(
			Schema.isTrimmed(),
			Schema.isPattern(/^[0-9a-f]{64}$/u, {
				message: "Print the report summary again to load the current version hash.",
			})
		)
	),
	weekStart: dateOnlyString,
});

export type WarDraftFormPayload = Schema.Schema.Type<typeof warDraftFormSchema>;

export type WarSubmitFormPayload = Schema.Schema.Type<
	typeof warSubmitFormSchema
>;
