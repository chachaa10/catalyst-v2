<script lang="ts">
	import ExternalList from "#lib/features/student/recruitment/external/external-list.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
	const loaded = $derived(await data.deferred);
</script>

<svelte:head>
	<title>External internship · Student · Catalyst</title>
</svelte:head>

<ExternalList data={loaded} />
