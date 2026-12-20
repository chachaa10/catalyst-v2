<script lang="ts">
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import NotebookPenIcon from "@hugeicons/core-free-icons/NotebookPenIcon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { formatStudentDate } from "#lib/features/student/format.ts";
	import { settle } from "#lib/settle.ts";

	import DeleteJournalDialog from "./delete-journal-dialog.svelte";
	import { copyHrefFor } from "./helpers.ts";
	import type {
		JournalActionData,
		JournalEntryData,
		JournalSaveData,
	} from "./types.ts";

	interface Props {
		form: JournalActionData | undefined;
		placementCompany: string;
		query: string;
		saved: JournalSaveData | undefined;
		selectedDate: string;
		selectedEntry: JournalEntryData | null;
		today: string;
	}

	let {
		form,
		placementCompany,
		query,
		saved,
		selectedDate,
		selectedEntry
	}: Props = $props();

	let entryId = $state<string | null>(untrack(() => selectedEntry?.id ?? null));
	let body = $state(untrack(() => selectedEntry?.body ?? ""));
	let busy = $state(false);
	let copyBusy = $state(false);
	let copyNote = $state("");
	let copyTone = $state<"error" | "ok" | "">("");
	let textareaRef = $state<HTMLTextAreaElement | null>(null);

	const selectionKey = (date: string, entry: JournalEntryData | null) =>
		`${date}|${entry?.id ?? ""}|${entry?.updatedAt ?? ""}`;

	let lastKey = $state(untrack(() => selectionKey(selectedDate, selectedEntry)));

	const currentKey = $derived(selectionKey(selectedDate, selectedEntry));

	$effect(() => {
		if (currentKey !== lastKey) {
			lastKey = currentKey;
			entryId = selectedEntry?.id ?? null;
			body = selectedEntry?.body ?? "";
			copyNote = "";
			copyTone = "";
		}
	});

	const dateLabel = $derived(formatStudentDate(selectedDate));
	const entryDate = $derived(selectedDate);
	const characterCount = $derived(body.length);
	const overLimit = $derived(characterCount > 4000);

	const saveError = $derived(
		form !== undefined && form.intent === "save" ? form.error : undefined
	);

	const bodyError = $derived(
		form !== undefined && form.intent === "save" ? form.fieldErrors?.["body"] : undefined
	);

	const dateError = $derived(
		form !== undefined && form.intent === "save"
			? form.fieldErrors?.["entryDate"]
			: undefined
	);

	const activeSaved = $derived(
		saved !== undefined && saved.entryDate === selectedDate ? saved : undefined
	);

	const deleteError = $derived(
		form !== undefined && form.intent === "delete" ? form.error : undefined
	);

	const copyHref = $derived(
		entryId === null ? null : copyHrefFor(entryId, selectedDate)
	);

	const copySelection = async () => {
		const textarea = textareaRef;

		const hasSelection =
			textarea !== null && textarea.selectionStart !== textarea.selectionEnd;

		const text =
			hasSelection && textarea !== null
				? body.slice(textarea.selectionStart, textarea.selectionEnd)
				: body;

		if (text.trim().length === 0) {
			copyTone = "error";
			copyNote = "Write or select text before copying.";

			return;
		}

		copyBusy = true;
		const result = await settle(() => navigator.clipboard.writeText(text));

		copyBusy = false;

		if (result.ok) {
			copyTone = "ok";
			copyNote = hasSelection
				? `Copied ${text.length} selected characters.`
				: `Copied the full entry (${text.length} characters).`;
		} else {
			copyTone = "error";
			copyNote = "Could not copy. Select the text and copy it manually.";
		}
	};
</script>

<Card.Root class="min-w-0">
	<Card.Header>
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="min-w-0">
				<Card.Title class="text-lg">Entry for {dateLabel}</Card.Title>
				<Card.Description>
					{placementCompany} · {entryId === null ? "New private entry" : "Saved private entry"}
				</Card.Description>
			</div>
			<span
				class="inline-flex h-6 shrink-0 items-center rounded-full border border-state-info-ink/30 bg-state-info-soft px-2 text-xs font-medium text-state-info-ink"
			>
				{entryId === null ? "Unsaved" : saved !== undefined && saved.entryDate === selectedDate && saved.mode !== "unchanged" ? "Saved" : "Saved entry"}
			</span>
		</div>
	</Card.Header>

	<Card.Content class="flex flex-col gap-5">
		<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
			<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
			<Alert.Title>Private to you</Alert.Title>
			<Alert.Description class="text-foreground/80">
				Only you can read and edit this journal. Advisers and employers cannot read it.
				Journaling is optional.
			</Alert.Description>
		</Alert.Root>

		{#if activeSaved}
			<Alert.Root class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink">
				<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
				<Alert.Title>{activeSaved.title}</Alert.Title>
				<Alert.Description class="text-foreground/80">
					<p>{activeSaved.text}</p>
					{#if activeSaved.changes.length > 0}
						<ul class="list-disc ps-4">
							{#each activeSaved.changes as change (change)}
								<li>{change}</li>
							{/each}
						</ul>
					{/if}
				</Alert.Description>
			</Alert.Root>
		{/if}

		{#if saveError}
			<Alert.Root variant="destructive">
				<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
				<Alert.Title>Journal entry not saved</Alert.Title>
				<Alert.Description>{saveError}</Alert.Description>
			</Alert.Root>
		{/if}

		<form
			novalidate
			method="POST"
			action={`?date=${encodeURIComponent(selectedDate)}${query.length > 0 ? `&q=${encodeURIComponent(query)}` : ""}&/save`}
			class="flex flex-col gap-4"
			use:enhance={() => {
				busy = true;
				return ({ update }) => {
					busy = false;
					return update();
				};
			}}
		>
			<input type="hidden" name="entryDate" value={selectedDate} />
			<input type="hidden" name="entryId" value={entryId ?? ""} />

			<Field.FieldGroup>
				<Field.Field data-invalid={bodyError !== undefined || dateError !== undefined}>
					<Field.FieldLabel for="journal-body">What did you work on?</Field.FieldLabel>
					<Textarea
						id="journal-body"
						name="body"
						bind:ref={textareaRef}
						bind:value={body}
						rows={14}
						class="min-h-64 text-sm leading-6"
						placeholder="Describe your tasks, what you learned, and what you want to remember."
						aria-invalid={bodyError !== undefined || dateError !== undefined}
						aria-describedby="journal-body-help"
					/>
					<Field.FieldDescription id="journal-body-help">
						Plain text up to 4,000 characters. One entry per date. Report edits never change
						this journal.
					</Field.FieldDescription>
					{#if bodyError}
						<Field.FieldError>{bodyError}</Field.FieldError>
					{:else if dateError}
						<Field.FieldError>{dateError}</Field.FieldError>
					{/if}
				</Field.Field>
			</Field.FieldGroup>

			<div class="flex flex-wrap items-center justify-between gap-2">
				<span
					class="font-mono text-xs tabular-nums {overLimit
						? 'font-semibold text-destructive'
						: 'text-muted-foreground'}"
				>
					{characterCount} / 4000 characters
				</span>
				{#if overLimit}
					<span class="text-xs text-destructive">Remove {characterCount - 4000} characters to save.</span>
				{/if}
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<Button type="submit" class="min-h-11" disabled={busy} aria-busy={busy}>
					{#if busy}
						<Spinner data-icon="inline-start" />
						Saving entry…
					{:else}
						<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
						{entryId === null ? "Save entry" : "Save changes"}
					{/if}
				</Button>
				<Button
					type="button"
					variant="outline"
					class="min-h-11"
					disabled={copyBusy}
					aria-busy={copyBusy}
					onclick={copySelection}
				>
					<HugeiconsIcon icon={Copy01Icon} data-icon="inline-start" aria-hidden="true" />
					{copyBusy ? "Copying…" : "Copy selected text"}
				</Button>
				{#if copyHref !== null}
					<Button href={copyHref} variant="outline" class="min-h-11">
						<HugeiconsIcon icon={NotebookPenIcon} data-icon="inline-start" aria-hidden="true" />
						Copy to weekly report
						<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
					</Button>
				{:else}
					<Button variant="outline" class="min-h-11" disabled>
						<HugeiconsIcon icon={NotebookPenIcon} data-icon="inline-start" aria-hidden="true" />
						Copy to weekly report
					</Button>
				{/if}
			</div>

			{#if copyNote}
				<p
					class="text-xs {copyTone === 'error' ? 'text-destructive' : 'text-state-success-ink'}"
					role="status"
				>
					{copyNote}
				</p>
			{/if}

			{#if entryId === null}
				<p class="text-xs text-muted-foreground">
					Save this entry first, then copy it to a weekly report. The report copies only the
					content you choose.
				</p>
			{/if}
		</form>

		{#if entryId !== null && selectedEntry !== null}
			<div class="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
				<p class="text-xs text-muted-foreground">
					Deleting removes this entry from your journal. You can write a new entry for {dateLabel}
					later.
				</p>
				<DeleteJournalDialog
					dateLabel={dateLabel}
					{deleteError}
					{entryDate}
					{query}
					entryId={entryId}
				/>
			</div>
		{/if}
	</Card.Content>
</Card.Root>
