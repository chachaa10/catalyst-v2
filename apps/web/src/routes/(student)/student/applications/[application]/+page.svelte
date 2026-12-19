<script lang="ts">
	import ApplicationDetailPage from "#lib/features/student/recruitment/applications/application-detail-page.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Application details · Student · Catalyst</title>
</svelte:head>

<ApplicationDetailPage {data} />
