<script lang="ts">
	import { page } from "$app/state";
	import type { Snippet } from "svelte";

	import type { ActionFeedback } from "#lib/feedback/action-toast-message.ts";
	import { roleBreadcrumbs } from "#lib/navigation/role-breadcrumbs.ts";
	import {
		accountUtilities,
		roleLabels,
	} from "#lib/navigation/work-nav.ts";
	import type { RoleKey } from "#lib/navigation/work-nav.ts";
	import { navigationGroupsFor } from "#lib/navigation/work-nav-icons.ts";

	import AppAccountMenu from "./app-account-menu.svelte";
	import AppFlash from "./app-flash.svelte";
	import AppShell from "./app-shell.svelte";

	interface Props {
		account: { email: string; name: string };
		children: Snippet;
		flash?: ActionFeedback | null | undefined;
		role: RoleKey;
	}

	let { account, children, flash, role }: Props = $props();

	const pathname = $derived(page.url.pathname);
	const breadcrumbs = $derived(roleBreadcrumbs(role, pathname));
	const navigation = $derived(navigationGroupsFor(role, pathname));
	const accountLinks = $derived(accountUtilities(role));
	const roleLabel = $derived(roleLabels[role]);
	const contentId = $derived(`${role.replaceAll("_", "-")}-content`);
</script>

<svelte:head>
	<title>{breadcrumbs.at(-1)?.label ?? roleLabel} · Catalyst</title>
</svelte:head>

<AppShell
	{breadcrumbs}
	brandSubtitle={`${roleLabel} workspace`}
	{contentId}
	mobileNavDescription={`${roleLabel} sections and sign out.`}
	mobileNavTitle={`${roleLabel} navigation`}
	navAriaLabel={`${roleLabel} sections`}
	navigation={navigation}
	{roleLabel}
	sidebarAriaLabel={`${roleLabel} navigation`}
>
	{#snippet footer(collapsed)}
		<AppAccountMenu
			{accountLinks}
			{collapsed}
			email={account.email}
			name={account.name}
		/>
	{/snippet}

	{#snippet afterHeader()}
		<AppFlash
			class="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 lg:px-8"
			{flash}
		/>
	{/snippet}

	{@render children()}
</AppShell>
