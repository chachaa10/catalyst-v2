<script lang="ts">
	import { resolve } from "$app/paths";
	import { page } from "$app/state";
	import BellIcon from "@hugeicons/core-free-icons/BellIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { Snippet } from "svelte";

	import { buildBreadcrumbs, groupForPath } from "#lib/admin/navigation.ts";
	import { adminPageIcon } from "#lib/admin/page-icons.ts";
	import AppAccountMenu from "#lib/components/app/app-account-menu.svelte";
	import AppFlash from "#lib/components/app/app-flash.svelte";
	import AppShell from "#lib/components/app/app-shell.svelte";
	import type { AppNavGroup } from "#lib/components/app/types.ts";
	import { accountUtilities, workSections } from "#lib/navigation/work-nav.ts";

	import type { LayoutData } from "./$types";

	interface Props {
		data: LayoutData;
		children: Snippet;
	}

	let { data, children }: Props = $props();

	const pathname = $derived(page.url.pathname);
	const crumbs = $derived(buildBreadcrumbs(pathname));
	const group = $derived(groupForPath(pathname));
	const sections = workSections.admin;
	const accountLinks = accountUtilities("admin");

	const isActive = (href: string) => {
		if (href === "/admin") {
			return pathname === "/admin";
		}

		return pathname === href || pathname.startsWith(`${href}/`);
	};

	const navModel: readonly AppNavGroup[] = $derived(
		sections.map((section) => ({
			id: section.id,
			label: section.id === "home" ? null : section.label,
			items: section.pages.map((item) => ({
				active: isActive(item.href),
				href: item.href,
				icon: adminPageIcon(item.href),
				id: item.href,
				label: item.label,
			})),
		}))
	);

	const displayName = $derived(
		data.user.name || data.user.email.split("@")[0] || "Admin"
	);
</script>

<svelte:head>
	<title>{pathname === "/admin" ? "Admin workspace" : (crumbs.at(-1)?.label ?? "Admin")} · Catalyst</title>
</svelte:head>

<AppShell
	brandSubtitle="Admin workspace"
	breadcrumbs={crumbs}
	contentClass="admin-page-surface"
	contentId="admin-content"
	contentKey={pathname}
	dataGroup={group}
	entryClass="admin-page-entry"
	mobileNavDescription="Admin sections and sign out."
	mobileNavTitle="Admin navigation"
	navAriaLabel="Admin sections"
	navigation={navModel}
	roleLabel="Admin"
	shellClass="admin-shell min-h-screen"
	sidebarAriaLabel="Admin"
>
	{#snippet footer(collapsed)}
		<AppAccountMenu
			{accountLinks}
			{collapsed}
			email={data.user.email}
			name={displayName}
		/>
	{/snippet}

	{#snippet headerActions()}
		{#if data.term}
			<p class="hidden max-w-56 truncate text-sm text-muted-foreground lg:block">
				{data.term.name} · {data.term.state}
			</p>
		{/if}
		<a
			href={resolve("admin#failed-notices")}
			class="relative inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-colors motion-safe:duration-150"
			aria-label={`Failed notices: ${data.failedNotices}`}
		>
			<HugeiconsIcon icon={BellIcon} class="size-5" aria-hidden="true" />
			{#if data.failedNotices > 0}
				<span
					class="absolute -top-0.5 -end-0.5 grid min-size-5 place-items-center rounded-full bg-destructive px-1 text-[0.65rem] font-semibold text-destructive-foreground"
				>
					{data.failedNotices}
				</span>
			{/if}
		</a>
	{/snippet}

	{#snippet afterHeader()}
		<AppFlash
			class="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 lg:px-8"
			flash={data.flash}
		/>
	{/snippet}

	{@render children()}
</AppShell>
