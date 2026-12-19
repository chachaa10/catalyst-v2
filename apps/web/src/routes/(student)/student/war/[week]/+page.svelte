<script lang="ts">
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import WarDetail from "#lib/features/student/work/war/war-detail.svelte";
	import type { WarActionData } from "#lib/features/student/work/war/types.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const actionForm = $derived(
		form === null || form === undefined
			? undefined
			: (form as unknown as WarActionData)
	);
	const blockedHref = $derived(
		data.war.kind === "blocked" &&
			(data.war.blockedCode === "no_placement" ||
				data.war.blockedCode === "placement_inactive")
			? "/student/placement"
			: "/student/war"
	);
	const blockedAction = $derived(
		blockedHref === "/student/placement"
			? "Open My placement"
			: "Back to weekly reports"
	);
	const pageTitle = $derived(
		data.war.kind === "ready"
			? `Week ${data.war.weekNumber} · Weekly report`
			: "Weekly report"
	);
</script>

<svelte:head>
	<title>{pageTitle} · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	{#if data.war.kind === "error"}
		<PageHeader
			title="Weekly report"
			description="Prepare, print, and submit a signed weekly accomplishment report."
		/>
		<FeedbackState
			kind="error"
			title="We could not load this weekly report"
			description={data.war.message}
			href="/student/war"
			actionLabel="Back to weekly reports"
		/>
	{:else if data.war.kind === "blocked"}
		<PageHeader
			title="Weekly report"
			description="Prepare, print, and submit a signed weekly accomplishment report."
		/>
		<FeedbackState
			kind="empty"
			title="This week is not open for a report"
			description={data.war.blockedReason}
			href={blockedHref}
			actionLabel={blockedAction}
		/>
	{:else}
		<WarDetail form={actionForm} week={data.war} />
	{/if}
</div>
