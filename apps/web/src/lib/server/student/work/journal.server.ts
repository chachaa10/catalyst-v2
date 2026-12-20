import type { Actor } from "@catalyst-v2/core/identity";
import {
	deleteJournalNote,
	journalDeleteSchema,
	journalNoteSchema,
	readJournalWorkspace,
	saveJournalNote,
} from "@catalyst-v2/core/ojt-records";
import type { JournalWorkspaceView } from "@catalyst-v2/core/ojt-records";
import { Schema } from "effect";

import { formatStudentDate } from "#lib/features/student/format.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import {
	failureOf,
	previewText,
	rawTextOf,
	trimmedTextOf,
} from "./form.server.ts";

export type JournalPageRead =
	| { readonly kind: "error"; readonly message: string }
	| JournalWorkspaceView;

export interface JournalSaveConsequence {
	readonly changes: string[];
	readonly characters: number;
	readonly entryDate: string;
	readonly entryId: string;
	readonly mode: "created" | "unchanged" | "updated";
	readonly text: string;
	readonly title: string;
}

export interface JournalDeleteSuccess {
	readonly dateLabel: string;
	readonly entryDate: string;
	readonly entryId: string;
	readonly redirectTo: string;
}

export type JournalSaveOutcome =
	| { readonly ok: true; readonly value: JournalSaveConsequence }
	| {
			readonly failure: {
				readonly error: string;
				readonly fieldErrors?: Record<string, string>;
				readonly intent: string;
			};
			readonly ok: false;
			readonly status: number;
	  };

export type JournalDeleteOutcome =
	| { readonly ok: true; readonly value: JournalDeleteSuccess }
	| {
			readonly failure: {
				readonly error: string;
				readonly fieldErrors?: Record<string, string>;
				readonly intent: string;
			};
			readonly ok: false;
			readonly status: number;
	  };

export const readJournalPage = async (input: {
	actor: Actor;
	date: string | null;
	search: string | null;
}): Promise<JournalPageRead> => {
	const result = await runServerEffect(
		readJournalWorkspace({
			actor: input.actor,
			date: input.date,
			search: input.search,
		})
	);

	if (!result.ok) {
		return { kind: "error", message: diagnose(result.error).message };
	}

	return result.value;
};

export const saveJournalFromForm = async (input: {
	actor: Actor;
	formData: FormData;
}): Promise<JournalSaveOutcome> => {
	const entryId = trimmedTextOf(input.formData, "entryId");
	const raw = {
		body: rawTextOf(input.formData, "body"),
		entryDate: trimmedTextOf(input.formData, "entryDate"),
		...(entryId.length > 0 ? { entryId } : {}),
	};
	const decoded = await runServerEffect(
		Schema.decodeUnknownEffect(journalNoteSchema, { errors: "all" })(raw)
	);

	if (!decoded.ok) {
		return {
			...failureOf(decoded.error, "save", {
				body: "journal entry",
				entryDate: "date",
			}),
			ok: false,
		};
	}

	const decodedEntryId = decoded.value.entryId?.trim() ?? "";
	const result = await runServerEffect(
		saveJournalNote({
			actor: input.actor,
			body: decoded.value.body,
			entryDate: decoded.value.entryDate,
			...(decodedEntryId.length > 0 ? { entryId: decodedEntryId } : {}),
		})
	);

	if (!result.ok) {
		return { ...failureOf(result.error, "save"), ok: false };
	}

	const { created, entry, previousBody } = result.value;
	const dateLabel = formatStudentDate(entry.entryDate);
	const unchanged = previousBody === entry.body;
	const changed = !created && !unchanged;
	const title = created
		? "Journal entry saved"
		: unchanged
			? "No changes"
			: "Journal entry updated";
	const text = created
		? `Journal entry for ${dateLabel} saved with ${entry.body.length} characters.`
		: unchanged
			? `No text changed. The entry for ${dateLabel} stays at ${entry.body.length} characters.`
			: `Journal entry for ${dateLabel} updated from ${previousBody?.length ?? 0} to ${entry.body.length} characters.`;
	const changes =
		changed && previousBody !== null
			? [
					`Entry text: "${previewText(previousBody)}" → "${previewText(entry.body)}"`,
				]
			: [];
	const value: JournalSaveConsequence = {
		changes,
		characters: entry.body.length,
		entryDate: entry.entryDate,
		entryId: entry.id,
		mode: created ? "created" : unchanged ? "unchanged" : "updated",
		text,
		title,
	};

	return { ok: true, value };
};

export const deleteJournalFromForm = async (input: {
	actor: Actor;
	formData: FormData;
}): Promise<JournalDeleteOutcome> => {
	const returnQuery = trimmedTextOf(input.formData, "returnQuery");
	const raw = {
		entryId: trimmedTextOf(input.formData, "entryId"),
		...(returnQuery.length > 0 && returnQuery.length <= 120
			? { returnQuery }
			: {}),
	};
	const decoded = await runServerEffect(
		Schema.decodeUnknownEffect(journalDeleteSchema, { errors: "all" })(raw)
	);

	if (!decoded.ok) {
		return {
			...failureOf(decoded.error, "delete"),
			ok: false,
		};
	}

	const result = await runServerEffect(
		deleteJournalNote({
			actor: input.actor,
			entryId: decoded.value.entryId,
		})
	);

	if (!result.ok) {
		return { ...failureOf(result.error, "delete"), ok: false };
	}

	const query = decoded.value.returnQuery;
	const redirectTo = `/student/journal?date=${encodeURIComponent(result.value.entryDate)}${query === undefined || query.length === 0 ? "" : `&q=${encodeURIComponent(query)}`}`;
	const value: JournalDeleteSuccess = {
		dateLabel: formatStudentDate(result.value.entryDate),
		entryDate: result.value.entryDate,
		entryId: result.value.id,
		redirectTo,
	};

	return { ok: true, value };
};
