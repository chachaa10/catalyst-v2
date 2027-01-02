<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import Library from "#lib/features/documents/library.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
	const loaded = $derived(await data.deferred);

	const library = $derived(
		loaded.library.kind === "ready" ? loaded.library.value : null
	);

	const actionForm = $derived(form ?? undefined);
</script>

<svelte:head>
	<title>Resume and documents · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Resume and documents"
		description="Keep one current resume for applications and a private library of supporting documents."
	/>

	{#if loaded.library.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your documents"
			description={loaded.library.message}
			href="/student/documents"
			actionLabel="Try again"
		/>
	{:else if library !== null}
		<Library readOnly={data.actor.graduated === true} {library} form={actionForm} />
	{/if}
</div>
