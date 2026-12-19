<script lang="ts">
	import NewRequest from "#lib/features/student/recruitment/external/new-request.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Register external internship · Student · Catalyst</title>
</svelte:head>

<NewRequest {data} />
