<script lang="ts">
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PlacementHours from "#lib/features/student/placement/placement-hours.svelte";
	import PlacementLinks from "#lib/features/student/placement/placement-links.svelte";
	import PlacementStatus from "#lib/features/student/placement/placement-status.svelte";
	import PlacementSummary from "#lib/features/student/placement/placement-summary.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);

	const view = $derived(
		loaded.placement.kind === "ready" ? loaded.placement.value : null
	);
</script>

<svelte:head>
	<title>My placement · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="My placement"
		description="Your current placement terms, official dates, clearance and attendance."
	>
		{#if view?.nextAction}
			<Button href={view.nextAction.href} class="min-h-11">
				{view.nextAction.label}
				<HugeiconsIcon
					icon={ArrowRight01Icon}
					class="size-4"
					aria-hidden="true"
				/>
			</Button>
		{/if}
	</PageHeader>

	{#if loaded.placement.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your placement"
			description={loaded.placement.message}
			href="/student/placement"
			actionLabel="Try again"
		/>
	{:else if loaded.placement.kind === "empty"}
		<FeedbackState
			kind="empty"
			title="You do not have a placement yet"
			description="Explore internships or register an external internship to start your OJT placement."
		/>
		<div class="flex flex-wrap gap-2">
			<Button href="/student/postings" class="min-h-11">Explore internships</Button>
			<Button href="/student/external/new" variant="outline" class="min-h-11">
				Register external internship
			</Button>
			<Button href="/student/requests/new" variant="outline" class="min-h-11">
				Help and requests
			</Button>
		</div>
	{:else if view}
		<PlacementSummary {view} />
		<PlacementStatus {view} />
		<PlacementHours hours={view.hours} />
		<PlacementLinks />
	{/if}
</div>
