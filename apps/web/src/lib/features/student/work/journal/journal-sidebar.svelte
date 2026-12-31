<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { formatStudentDate } from "#lib/features/student/format.ts";
	import { cn } from "#lib/utils.js";

	import { clipBody, journalHref } from "./helpers.ts";
	import type { JournalEntryData } from "./types.ts";

	interface Props {
		dateNotice: string | null;
		entries: JournalEntryData[];
		query: string;
		selectedDate: string;
		today: string;
		totalCount: number;
	}

	let {
		dateNotice,
		entries,
		query,
		selectedDate,
		today,
		totalCount,
	}: Props = $props();

	const countLabel = $derived(
		query.length > 0
			? `Showing ${entries.length} of ${totalCount} saved entries`
			: `${totalCount} saved ${totalCount === 1 ? "entry" : "entries"} in this placement`
	);
</script>

<Card.Root class="min-w-0">
	<Card.Header>
		<Card.Title class="text-base">Journal entries</Card.Title>
		<Card.Description>{countLabel}</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{#if dateNotice}
			<p
				class="rounded-lg border border-state-warning-ink/40 bg-state-warning-soft px-3 py-2 text-xs font-medium text-state-warning-ink"
				role="status"
			>
				{dateNotice}
			</p>
		{/if}

		<form method="GET" action="/student/journal" novalidate class="flex flex-col gap-2">
			<FormField id="journal-date" label="Entry date">
				{#snippet children({ id })}
					<Input
						{id}
						name="date"
						type="date"
						value={selectedDate}
						max={today}
						class="h-11"
						onchange={(event) => {
							event.currentTarget.form?.requestSubmit();
						}}
					/>
				{/snippet}
			</FormField>
			{#if query.length > 0}
				<input type="hidden" name="q" value={query} />
			{/if}
			<Button type="submit" variant="outline" class="min-h-11 w-full justify-center">
				Open date
			</Button>
		</form>

		<form method="GET" action="/student/journal" novalidate class="flex flex-col gap-2">
			<FormField id="journal-search" label="Search entries" optional>
				{#snippet children({ id })}
					<Input
						{id}
						name="q"
						type="search"
						value={query}
						placeholder="Search your notes"
						class="h-11"
					/>
				{/snippet}
			</FormField>
			<input type="hidden" name="date" value={selectedDate} />
			<div class="flex flex-wrap gap-2">
				<Button type="submit" variant="outline" class="min-h-11">
					<HugeiconsIcon icon={Search01Icon} data-icon="inline-start" aria-hidden="true" />
					Search
				</Button>
				{#if query.length > 0}
					<Button href={journalHref(selectedDate, "")} variant="ghost" class="min-h-11">
						Clear search
					</Button>
				{/if}
			</div>
		</form>

		<div class="border-t border-border pt-4">
			<h3 class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
				Recent entries
			</h3>
			<div class="mt-2">
				{#if entries.length === 0}
					{#if query.length > 0}
						<FeedbackState
							kind="empty"
							title="No entries match your search"
							description={`No entries contain "${query}".`}
							href={journalHref(selectedDate, "")}
							actionLabel="Clear search"
						/>
					{:else}
						<FeedbackState
							kind="empty"
							title="No entries yet"
							description={`Write your first private entry for ${formatStudentDate(selectedDate)}.`}
						/>
					{/if}
				{:else}
					<ul class="flex flex-col gap-1">
						{#each entries as entry (entry.id)}
							{@const selected = entry.entryDate === selectedDate}
							<li>
								<a
									href={resolve(toAppPath(journalHref(entry.entryDate, query)))}
									aria-current={selected ? "page" : undefined}
									class={cn(
										"relative flex flex-col gap-0.5 rounded-lg py-2.5 ps-3 pe-2.5 no-underline outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
										selected
											? "bg-state-info-soft text-foreground"
											: "text-foreground hover:bg-muted"
									)}
								>
									<span
										aria-hidden="true"
										class={cn(
											"absolute inset-y-2 start-0 w-[3px] rounded-full",
											selected ? "bg-state-info-ink" : "bg-transparent"
										)}
									></span>
									<span class="flex items-center justify-between gap-2 text-sm font-medium">
										<span>{formatStudentDate(entry.entryDate)}</span>
										{#if selected}
											<span class="text-xs font-semibold text-state-info-ink">Open</span>
										{/if}
									</span>
									<span
										class={cn(
											"line-clamp-2 text-xs leading-5",
											selected ? "text-foreground/80" : "text-muted-foreground"
										)}
									>
										{clipBody(entry.body)}
									</span>
								</a>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</div>
	</Card.Content>
</Card.Root>
