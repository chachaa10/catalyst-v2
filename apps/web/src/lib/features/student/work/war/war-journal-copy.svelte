<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import NotebookPenIcon from "@hugeicons/core-free-icons/NotebookPenIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { formatStudentDate } from "#lib/features/student/format.ts";

	import { dayLabel } from "./helpers.ts";
	import type { StudentWarDay, WarJournalEntry } from "./types.ts";

	interface Props {
		copyJournal: WarJournalEntry | null;
		days: readonly StudentWarDay[];
		journalEntries: readonly WarJournalEntry[];
		notice: string | null;
		onCopy: (entry: WarJournalEntry) => void;
	}

	let { copyJournal, days, journalEntries, notice, onCopy }: Props = $props();

	const workedDateSet = $derived(
		new Set(days.filter((day) => day.worked).map((day) => day.date))
	);
</script>

<Card.Root>
	<Card.Header>
		<div class="min-w-0">
			<Card.Title class="text-lg">Copy from journal</Card.Title>
			<Card.Description>
				Private notes for this week. Copying fills only your report accomplishments field.
				Your journal entry stays unchanged.
			</Card.Description>
		</div>
	</Card.Header>
	<Card.Content class="flex flex-col gap-3">
		{#if copyJournal !== null}
			<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>
					Journal note selected for {dayLabel(copyJournal.entryDate)}
				</Alert.Title>
				<Alert.Description class="text-foreground/80">
					<p class="whitespace-pre-wrap">{copyJournal.body}</p>
					{#if workedDateSet.has(copyJournal.entryDate)}
						<div class="mt-2">
							<Button
								type="button"
								variant="outline"
								size="sm"
								class="min-h-11"
								onclick={() => onCopy(copyJournal)}
							>
								<HugeiconsIcon
									icon={Copy01Icon}
									data-icon="inline-start"
									aria-hidden="true"
								/>
								Copy note into {formatStudentDate(copyJournal.entryDate)} accomplishments
							</Button>
						</div>
					{:else}
						<p class="mt-1 text-xs">
							This date has no active time record, so it has no accomplishments editor.
						</p>
					{/if}
				</Alert.Description>
			</Alert.Root>
		{/if}

		{#if journalEntries.length === 0}
			<p
				class="rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground"
			>
				No journal notes for this week. Journaling is optional.
				<a class="underline underline-offset-2" href={resolve(toAppPath("/student/journal"))}>Open Daily journal</a>
			</p>
		{:else}
			<ul class="flex flex-col gap-2">
				{#each journalEntries as entry (entry.id)}
					{@const selected = copyJournal?.id === entry.id}
					{@const canCopy = workedDateSet.has(entry.entryDate)}
					<li
						class="flex flex-wrap items-start justify-between gap-3 rounded-lg border px-3 py-3 {selected
							? 'border-state-info-ink bg-state-info-soft'
							: 'border-border'}"
					>
						<div class="min-w-0 flex-1">
							<p class="text-sm font-medium text-foreground">
								{dayLabel(entry.entryDate)} · {formatStudentDate(entry.entryDate)}
							</p>
							<p
								class="mt-1 line-clamp-3 text-sm whitespace-pre-wrap {selected
									? 'text-foreground/80'
									: 'text-muted-foreground'}"
							>
								{entry.body}
							</p>
						</div>
						{#if canCopy}
							<Button
								type="button"
								variant="outline"
								size="sm"
								class="min-h-11"
								onclick={() => onCopy(entry)}
								aria-label={`Copy journal note from ${formatStudentDate(entry.entryDate)} into the report`}
							>
								<HugeiconsIcon
									icon={Copy01Icon}
									data-icon="inline-start"
									aria-hidden="true"
								/>
								Copy to report
							</Button>
						{:else}
							<p
								class="flex items-center gap-1.5 text-xs {selected
									? 'text-foreground/80'
									: 'text-muted-foreground'}"
							>
								<HugeiconsIcon icon={NotebookPenIcon} class="size-3.5" aria-hidden="true" />
								No time record for this day.
							</p>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		{#if notice !== null && notice.length > 0}
			<p class="text-sm text-state-success-ink" role="status">{notice}</p>
		{/if}
	</Card.Content>
</Card.Root>
