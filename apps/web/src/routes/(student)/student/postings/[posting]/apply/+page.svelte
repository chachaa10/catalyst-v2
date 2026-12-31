<script lang="ts">
	import ApplyPage from "#lib/features/applications/student/apply/apply-page.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Apply · Student · Catalyst</title>
</svelte:head>

<ApplyPage {data} />
