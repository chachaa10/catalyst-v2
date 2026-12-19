<script lang="ts">
	import ExternalDetail from "#lib/features/student/recruitment/external/external-detail.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>External internship request · Student · Catalyst</title>
</svelte:head>

<ExternalDetail {data} />
