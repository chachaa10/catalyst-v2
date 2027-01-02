<script lang="ts">
	import Broadcasts from "#lib/features/broadcasts.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Announcements · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader
		title="Announcements"
		description="Publish school announcements and manage drafts, schedules, and archived notices."
	/>
	<Broadcasts {...data} {form} />
</div>
