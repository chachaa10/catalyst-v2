<script lang="ts">
	import { page } from "$app/state";
	import type { Snippet } from "svelte";

	import AppAccountMenu from "#lib/components/app/app-account-menu.svelte";
	import AppShell from "#lib/components/app/app-shell.svelte";
	import type { AppNavGroup } from "#lib/components/app/types.ts";
	import type { RoleHomeAccount } from "#lib/features/role-home/role-home.ts";
	import { roleBreadcrumbs } from "#lib/navigation/role-breadcrumbs.ts";
	import { workNavIcons } from "#lib/navigation/work-nav-icons.ts";
	import {
		accountUtilities,
		roleLabels,
		workSections,
	} from "#lib/navigation/work-nav.ts";

	interface Props {
		account: RoleHomeAccount;
		children: Snippet;
	}

	let { account, children }: Props = $props();

	const role = $derived(account.role);
	const pathname = $derived(page.url.pathname);
	const breadcrumbs = $derived(roleBreadcrumbs(role, pathname));
	const paths = $derived(accountUtilities(role));
	const sections = $derived(workSections[role]);
	const roleLabel = $derived(roleLabels[role]);
	const contentId = $derived(`${role.replaceAll("_", "-")}-content`);

	const navModel: readonly AppNavGroup[] = $derived(
		sections.map((section) => ({
			id: section.id,
			label: section.id === "home" ? null : section.label,
			items: section.pages.map((item) => ({
				active:
					section.id === "home"
						? pathname === item.href
						: pathname === item.href ||
							pathname.startsWith(`${item.href}/`),
				href: item.href,
				icon: workNavIcons[section.icon],
				id: item.href,
				label: item.label,
			})),
		}))
	);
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
	navigation={navModel}
	{roleLabel}
	sidebarAriaLabel={`${roleLabel} navigation`}
>
	{#snippet footer(collapsed)}
		<AppAccountMenu
			accountLinks={paths}
			{collapsed}
			email={account.email}
			name={account.name}
		/>
	{/snippet}

	{@render children()}
</AppShell>
