<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import CompletionSummary from "#lib/features/student/records/completion-summary.svelte";
	import RecordsCurrentSummary from "#lib/features/student/records/records-current-summary.svelte";
	import RecordsPlacementRow from "#lib/features/student/records/records-placement-row.svelte";
	import PlacementHours from "#lib/features/student/placement/placement-hours.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);

	const view = $derived(
		loaded.result.kind === "ready" ? loaded.result.value : null
	);

	const overview = $derived(
		view?.current && view.hours && view.completion
			? {
					completion: view.completion,
					current: view.current,
					hours: view.hours,
					placements: view.placements,
				}
			: null
	);
</script>

<svelte:head>
	<title>OJT records · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="OJT records"
		description="Official hours, completion, carry-over and prior placements. Only approved time records and authorized carry-over count."
	/>

	{#if loaded.result.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your OJT records"
			description={loaded.result.message}
			href={loaded.retryHref}
			actionLabel="Try again"
		/>
	{:else if view}
		{#if view.placements.length === 0}
			<FeedbackState
				kind="empty"
				title="No OJT records yet"
				description="Your official hours, completion state and prior placements will appear after your placement is confirmed."
			/>
			<div class="flex flex-wrap gap-2">
				<Button href="/student" class="min-h-11">
					Go to Home
				</Button>
				<Button href="/student/placement" variant="outline" class="min-h-11">
					My placement
				</Button>
				<Button href="/student/requirements" variant="outline" class="min-h-11">
					Requirements
				</Button>
			</div>
		{:else if overview}
			<RecordsCurrentSummary item={overview.current} />
			<PlacementHours hours={overview.hours} />
			<CompletionSummary
				completion={overview.completion}
				statusKey={overview.current.statusKey}
			/>

			<section
				class="rounded-xl border border-border bg-card"
				aria-labelledby="ojt-placements-heading"
			>
				<div class="flex flex-wrap items-start justify-between gap-2 px-4 py-4 sm:px-5">
					<div>
						<h2 id="ojt-placements-heading" class="text-lg font-semibold">
							Placements and history
						</h2>
						<p class="mt-0.5 text-sm text-muted-foreground">
							Every placement record for this student. Open a record to review its
							own approved hours and source entries.
						</p>
					</div>
					<span class="shrink-0 font-mono text-xs text-muted-foreground">
						{overview.placements.length}
						{overview.placements.length === 1 ? "placement" : "placements"}
					</span>
				</div>
				<ul class="divide-y divide-border border-t border-border">
					{#each overview.placements as item (item.slug)}
						<li>
							<RecordsPlacementRow {item} />
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/if}
</div>
