<script lang="ts">
	import NotificationPreferencesView from "#lib/features/student/account/notification-preferences/notification-preferences-view.svelte";
	import PageHeader from "#lib/features/student/components/page-header.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Notification preferences · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Notification preferences"
		description="How the school sends you in-app and email notices. Per-category email preferences are not yet configurable in this release."
	/>

	<NotificationPreferencesView view={data.policy} />
</div>
