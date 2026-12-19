<script lang="ts">
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import Library from "#lib/features/student/account/documents/library.svelte";
	import type { DocumentActionData } from "#lib/features/student/account/documents/types.ts";
	import PageHeader from "#lib/features/student/components/page-header.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const library = $derived(
		data.library.kind === "ready" ? data.library.value : null
	);

	const actionForm = $derived(form ?? undefined);
</script>

<svelte:head>
	<title>Résumé and documents · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Résumé and documents"
		description="Keep one current résumé for applications and a private library of supporting documents."
	/>

	{#if data.library.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your documents"
			description={data.library.message}
			href="/student/documents"
			actionLabel="Try again"
		/>
	{:else if library !== null}
		<Library {library} form={actionForm} />
	{/if}
</div>
