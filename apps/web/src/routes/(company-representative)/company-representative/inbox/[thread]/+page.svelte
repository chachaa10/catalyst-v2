<script lang="ts">
	import RepresentativeInboxThreadPage from "#lib/features/company/communication/inbox-thread-page.svelte";
	import type { InboxThreadActionData } from "#lib/features/student/communication/types.ts";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();

	const actionForm: InboxThreadActionData | undefined = $derived(form ?? undefined);
</script>

<svelte:head>
	<title>Conversation · Company Representative · Catalyst</title>
</svelte:head>

<RepresentativeInboxThreadPage {data} form={actionForm} />
