<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import WarWeekList from "#lib/features/student/work/war/war-week-list.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);
</script>

<svelte:head>
	<title>Weekly reports · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Weekly reports"
		description="Prepare weekly accomplishment reports from your time records, print the school summary, and upload the signed PDF."
	/>

	{#if loaded.war.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your weekly reports"
			description={loaded.war.message}
			href="/student/war"
			actionLabel="Try again"
		/>
	{:else if loaded.war.kind === "blocked"}
		<FeedbackState
			kind="empty"
			title="Weekly reports open with an active placement"
			description={loaded.war.blockedReason}
			href="/student/placement"
			actionLabel="Open My placement"
		/>
	{:else if loaded.war.kind === "empty"}
		<FeedbackState
			kind="empty"
			title="No worked weeks yet"
			description={loaded.war.emptyReason}
			href="/student/time-records"
			actionLabel="Open Time records"
		/>
	{:else}
		<WarWeekList overview={loaded.war} />
	{/if}
</div>
