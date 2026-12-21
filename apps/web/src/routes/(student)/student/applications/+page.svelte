<script lang="ts">
	import ApplicationsPage from "#lib/features/student/recruitment/applications/applications-page.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>My applications · Student · Catalyst</title>
</svelte:head>

<ApplicationsPage {data} />
