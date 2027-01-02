<script lang="ts">
	import SavedPage from "#lib/features/jobs/saved-page.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);
</script>

<svelte:head>
	<title>Saved · Student · Catalyst</title>
</svelte:head>

<SavedPage data={loaded} />
