<script lang="ts">
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import DataRequestsView from "#lib/features/student/account/data-requests/data-requests-view.svelte";
	import type { DataRequestActionData } from "#lib/features/student/account/data-requests/types.ts";
	import PageHeader from "#lib/features/student/components/page-header.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const requests = $derived(
		data.dataRequests.kind === "ready" ? data.dataRequests.value : null
	);
	const actionForm = $derived(
		form === null || form === undefined
			? undefined
			: (form as unknown as DataRequestActionData)
	);
</script>

<svelte:head>
	<title>Data privacy requests · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Data privacy requests"
		description="Ask the school for access to your data or request correction, objection, erasure, blocking, portability or consent withdrawal."
	/>

	{#if data.dataRequests.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your data requests"
			description={data.dataRequests.message}
			href="/student/data-requests"
			actionLabel="Try again"
		/>
	{:else if requests !== null}
		<DataRequestsView form={actionForm} requests={requests} />
	{/if}
</div>
