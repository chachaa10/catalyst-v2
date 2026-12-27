<script lang="ts">
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";

	import RepresentativeInboxPage from "#lib/features/company/communication/inbox-page.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import type { InboxPageActionData } from "#lib/features/student/communication/types.ts";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();

	const actionForm: InboxPageActionData | undefined = $derived(form ?? undefined);
</script>

<svelte:head>
	<title>Inbox · Company Representative · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<RepresentativeInboxPage {data} form={actionForm} />
</RoleHomeShell>
