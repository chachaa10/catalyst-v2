<script lang="ts">
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import WarWeekList from "#lib/features/student/work/war/war-week-list.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Weekly reports · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Weekly reports"
		description="Prepare weekly accomplishment reports from your time records, print the school summary, and upload the signed PDF."
	/>

	{#if data.war.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your weekly reports"
			description={data.war.message}
			href="/student/war"
			actionLabel="Try again"
		/>
	{:else if data.war.kind === "blocked"}
		<FeedbackState
			kind="empty"
			title="Weekly reports open with an active placement"
			description={data.war.blockedReason}
			href="/student/placement"
			actionLabel="Open My placement"
		/>
	{:else if data.war.kind === "empty"}
		<FeedbackState
			kind="empty"
			title="No worked weeks yet"
			description={data.war.emptyReason}
			href="/student/time-records"
			actionLabel="Open Time records"
		/>
	{:else}
		<WarWeekList overview={data.war} />
	{/if}
</div>
