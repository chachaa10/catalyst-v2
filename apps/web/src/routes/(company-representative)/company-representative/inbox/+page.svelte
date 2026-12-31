<script lang="ts">
	import RepresentativeInboxPage from "#lib/features/company/communication/inbox-page.svelte";
	import type { InboxPageActionData } from "#lib/features/student/communication/types.ts";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();

	const actionForm: InboxPageActionData | undefined = $derived(form ?? undefined);
</script>

<svelte:head>
	<title>Inbox · Company Representative · Catalyst</title>
</svelte:head>

<RepresentativeInboxPage {data} form={actionForm} />
