<script lang="ts">
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";

	import RepresentativeInboxThreadPage from "#lib/features/company/communication/inbox-thread-page.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import type { InboxThreadActionData } from "#lib/features/student/communication/types.ts";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();

	const actionForm: InboxThreadActionData | undefined = $derived(form ?? undefined);
</script>

<svelte:head>
	<title>Conversation · Company Representative · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<RepresentativeInboxThreadPage {data} form={actionForm} />
</RoleHomeShell>
