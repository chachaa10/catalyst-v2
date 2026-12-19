<script lang="ts">
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import NewRequestView from "#lib/features/student/account/requests/new-request-view.svelte";
	import type { RequestActionData } from "#lib/features/student/account/requests/types.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const options = $derived(data.page.kind === "ready" ? data.page.value : null);

	const actionForm = $derived(
		form === null || form === undefined
			? undefined
			: (form as unknown as RequestActionData)
	);
</script>

<svelte:head>
	<title>New request · Help and requests · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="New request"
		description="Choose the request type that fits what you need. Only supported request types are shown."
	>
		<Button href="/student/requests" variant="outline" class="min-h-11">
			Back to requests
		</Button>
	</PageHeader>

	{#if data.page.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load the request options"
			description={data.page.message}
			href="/student/requests/new"
			actionLabel="Try again"
		/>
	{:else if options}
		<NewRequestView
			form={actionForm}
			{options}
			selectedType={data.selectedType}
		/>
	{/if}
</div>
