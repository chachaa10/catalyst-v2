import { journalBodyMaxLength } from "@core/modules/placements/domain/lcc-workflow";
import { Data } from "effect";

import { isValidDateOnly } from "./time-calendar";

export interface JournalFieldProblem {
	field: "body" | "entryDate";
	message: string;
}

export class JournalValidationError extends Data.TaggedError(
	"JournalValidationError"
)<{
	readonly code: "VALIDATION";
	readonly fieldErrors: Record<string, string>;
	readonly message: string;
}> {}

export const journalEntryProblems = (input: {
	body: string;
	entryDate: string;
	today: string;
}): JournalFieldProblem[] => {
	const problems: JournalFieldProblem[] = [];

	if (input.body.trim().length === 0) {
		problems.push({ field: "body", message: "Write the journal entry." });
	}

	if (input.body.length > journalBodyMaxLength) {
		problems.push({
			field: "body",
			message: `Keep the journal entry to ${journalBodyMaxLength} characters or fewer.`,
		});
	}

	if (!isValidDateOnly(input.entryDate)) {
		problems.push({
			field: "entryDate",
			message: "Enter a valid entry date.",
		});
	} else if (input.entryDate > input.today) {
		problems.push({
			field: "entryDate",
			message: "Future dates are not allowed. Use today or an earlier date.",
		});
	}

	return problems;
};

export const journalMatchesSearch = (
	entry: { body: string; entryDate: string },
	query: string
) => {
	const needle = query.trim().toLowerCase();

	if (needle.length === 0) {
		return true;
	}

	return (
		entry.body.toLowerCase().includes(needle) ||
		entry.entryDate.toLowerCase().includes(needle)
	);
};

export const journalPreview = (body: string, limit = 120) => {
	const compact = body.replaceAll(/\s+/gu, " ").trim();

	return compact.length <= limit ? compact : `${compact.slice(0, limit - 1)}…`;
};
