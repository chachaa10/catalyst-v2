<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import WarDetail from "#lib/features/student/work/war/war-detail.svelte";
	import type { WarActionData } from "#lib/features/student/work/war/types.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const actionForm: WarActionData | undefined = $derived(form ?? undefined);

	const blockedHref = $derived(
		loaded.war.kind === "blocked" &&
			(loaded.war.blockedCode === "no_placement" ||
				loaded.war.blockedCode === "placement_inactive")
			? "/student/placement"
			: "/student/war"
	);

	const blockedAction = $derived(
		blockedHref === "/student/placement"
			? "Open My placement"
			: "Back to weekly reports"
	);

	const pageTitle = $derived(
		loaded.war.kind === "ready"
			? `Week ${loaded.war.weekNumber} · Weekly report`
			: "Weekly report"
	);
</script>

<svelte:head>
	<title>{pageTitle} · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	{#if loaded.war.kind === "error"}
		<PageHeader
			title="Weekly report"
			description="Prepare, print, and submit a signed weekly accomplishment report."
		/>
		<FeedbackState
			kind="error"
			title="We could not load this weekly report"
			description={loaded.war.message}
			href="/student/war"
			actionLabel="Back to weekly reports"
		/>
	{:else if loaded.war.kind === "blocked"}
		<PageHeader
			title="Weekly report"
			description="Prepare, print, and submit a signed weekly accomplishment report."
		/>
		<FeedbackState
			kind="empty"
			title="This week is not open for a report"
			description={loaded.war.blockedReason}
			href={blockedHref}
			actionLabel={blockedAction}
		/>
	{:else}
		<WarDetail form={actionForm} week={loaded.war} />
	{/if}
</div>
