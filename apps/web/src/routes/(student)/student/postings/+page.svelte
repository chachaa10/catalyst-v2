<script lang="ts">
	import ExplorePage from "#lib/features/jobs/explore-page.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Explore internships · Student · Catalyst</title>
</svelte:head>

<ExplorePage {data} />
