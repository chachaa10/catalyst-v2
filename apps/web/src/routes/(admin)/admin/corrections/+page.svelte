<script lang="ts">
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import ReviewQueue from "#lib/features/admin/components/correction-review.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	const loaded = $derived(await data.deferred);
</script>

<svelte:head>
	<title>Account corrections · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader
		title="Account corrections"
		description="Review proposed changes against the account holder’s records."
	/>
	<ReviewQueue queue={loaded.queue} {form} />
</div>
