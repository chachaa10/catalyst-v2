<script lang="ts">
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import Broadcasts from "#lib/features/broadcasts.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Announcements · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader
		title="Announcements"
		description="Publish announcements for your assigned students and manage drafts and schedules."
	/>
	<Broadcasts {...data} {form} />
</div>
