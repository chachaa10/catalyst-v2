import { authorize } from "@core/modules/identity/identity.public";
import {
	JournalValidationError,
	journalEntryProblems,
	journalMatchesSearch,
} from "@core/modules/ojt-records/domain/journal-entry";
import {
	isValidDateOnly,
	manilaDateOnly,
} from "@core/modules/ojt-records/domain/time-calendar";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { JournalRepository } from "./ports/journal-repository";
import type {
	JournalEntryRow,
	JournalPlacementView,
} from "./ports/journal-repository";

export interface JournalWorkspaceBlocked {
	readonly blockedReason: string;
	readonly kind: "blocked";
	readonly today: string;
}

export interface JournalWorkspaceReady {
	readonly blockedReason: null;
	readonly dateNotice: string | null;
	readonly entries: JournalEntryRow[];
	readonly kind: "ready";
	readonly placement: JournalPlacementView;
	readonly search: string;
	readonly selected: JournalEntryRow | null;
	readonly selectedDate: string;
	readonly today: string;
	readonly totalCount: number;
}

export type JournalWorkspaceView =
	| JournalWorkspaceBlocked
	| JournalWorkspaceReady;

export const readJournalWorkspace = Effect.fn("ojt-records.readJournalWorkspace")(
	function* readJournalWorkspace(input: {
		actor: Actor;
		date: string | null;
		search: string | null;
	}) {
		yield* authorize({
			action: "read",
			actor: input.actor,
			resource: "journal",
			targetType: "daily_journal",
		});
		const repository = yield* JournalRepository;
		const workspace = yield* repository.readWorkspace({
			actorId: input.actor.userId,
		});
		const today = manilaDateOnly(yield* DateTime.nowAsDate);

		if (workspace.placement === null || workspace.blockedReason !== null) {
			const blocked: JournalWorkspaceBlocked = {
				blockedReason:
					workspace.blockedReason ??
					"Journal entries open when your placement is active.",
				kind: "blocked",
				today,
			};

			return blocked;
		}

		const requested = input.date?.trim() ?? "";
		let selectedDate = today;
		let dateNotice: string | null = null;

		if (requested.length > 0) {
			if (!isValidDateOnly(requested)) {
				dateNotice = "That date is not valid. Showing today instead.";
			} else if (requested > today) {
				dateNotice = "Future dates are not allowed. Showing today instead.";
			} else {
				selectedDate = requested;
			}
		}

		const search = input.search?.trim() ?? "";
		const entries = workspace.entries.filter((entry) =>
			journalMatchesSearch(entry, search)
		);
		const selected =
			workspace.entries.find((entry) => entry.entryDate === selectedDate) ??
			null;
		const ready: JournalWorkspaceReady = {
			blockedReason: null,
			dateNotice,
			entries,
			kind: "ready",
			placement: workspace.placement,
			search,
			selected,
			selectedDate,
			today,
			totalCount: workspace.entries.length,
		};

		return ready;
	}
);

export const saveJournalNote = Effect.fn("ojt-records.saveJournalNote")(
	function* saveJournalNote(input: {
		actor: Actor;
		body: string;
		entryDate: string;
		entryId?: string | null;
	}) {
		const entryId =
			input.entryId === undefined ||
			input.entryId === null ||
			input.entryId.trim().length === 0
				? null
				: input.entryId.trim();

		yield* authorize({
			action: entryId === null ? "create" : "update",
			actor: input.actor,
			resource: "journal",
			targetId: entryId,
			targetType: "daily_journal",
		});
		const today = manilaDateOnly(yield* DateTime.nowAsDate);
		const problems = journalEntryProblems({
			body: input.body,
			entryDate: input.entryDate,
			today,
		});

		if (problems.length > 0) {
			const fieldErrors: Record<string, string> = {};

			for (const problem of problems) {
				if (fieldErrors[problem.field] === undefined) {
					fieldErrors[problem.field] = problem.message;
				}
			}

			const first = problems[0];

			return yield* new JournalValidationError({
				code: "VALIDATION",
				fieldErrors,
				message: first?.message ?? "Check the journal entry and try again.",
			});
		}

		const repository = yield* JournalRepository;

		return yield* repository.saveEntry({
			actorId: input.actor.userId,
			body: input.body.trim(),
			entryDate: input.entryDate,
			entryId,
		});
	}
);

export const deleteJournalNote = Effect.fn("ojt-records.deleteJournalNote")(
	function* deleteJournalNote(input: { actor: Actor; entryId: string }) {
		yield* authorize({
			action: "delete",
			actor: input.actor,
			resource: "journal",
			targetId: input.entryId,
			targetType: "daily_journal",
		});
		const repository = yield* JournalRepository;

		return yield* repository.deleteEntry({
			actorId: input.actor.userId,
			entryId: input.entryId,
		});
	}
);
