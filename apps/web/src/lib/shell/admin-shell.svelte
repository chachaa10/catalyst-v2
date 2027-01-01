<script lang="ts">
	import { resolve } from "$app/paths";
	import { page } from "$app/state";
	import BellIcon from "@hugeicons/core-free-icons/BellIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { Snippet } from "svelte";

	import * as Tooltip from "#lib/components/ui/tooltip/index.js";
	import type { ActionFeedback } from "#lib/feedback/action-toast-message.ts";
	import { roleBreadcrumbs } from "#lib/navigation/role-breadcrumbs.ts";
	import {
		accountUtilities,
		roleLabels,
		sectionIdFor,
	} from "#lib/navigation/work-nav.ts";
	import { navigationGroupsFor } from "#lib/navigation/work-nav-icons.ts";

	import AppAccountMenu from "./app-account-menu.svelte";
	import AppFlash from "./app-flash.svelte";
	import AppShell from "./app-shell.svelte";

	interface Props {
		account: { email: string; name: string };
		children: Snippet;
		failedNotices: number;
		flash?: ActionFeedback | null | undefined;
		term?: { name: string; state: string } | null | undefined;
	}

	let { account, children, failedNotices, flash, term }: Props = $props();

	const pathname = $derived(page.url.pathname);
	const breadcrumbs = $derived(roleBreadcrumbs("admin", pathname));
	const group = $derived(sectionIdFor("admin", pathname));
	const navigation = $derived(navigationGroupsFor("admin", pathname));
	const accountLinks = $derived(accountUtilities("admin"));
	const roleLabel = roleLabels.admin;

	const displayName = $derived(
		account.name || account.email.split("@")[0] || "Admin"
	);
</script>

<svelte:head>
	<title>{pathname === "/admin"
		? "Admin workspace"
		: (breadcrumbs.at(-1)?.label ?? "Admin")} · Catalyst</title>
</svelte:head>

<AppShell
	brandSubtitle="Admin workspace"
	{breadcrumbs}
	contentClass="admin-page-surface"
	contentId="admin-content"
	contentKey={pathname}
	dataGroup={group}
	entryClass="admin-page-entry"
	mobileNavDescription="Admin sections and sign out."
	mobileNavTitle="Admin navigation"
	navAriaLabel="Admin sections"
	navigation={navigation}
	{roleLabel}
	shellClass="admin-shell min-h-screen"
	sidebarAriaLabel="Admin"
>
	{#snippet footer(collapsed)}
		<AppAccountMenu
			{accountLinks}
			{collapsed}
			email={account.email}
			name={displayName}
		/>
	{/snippet}

	{#snippet headerActions()}
		{#if term}
			<p class="hidden max-w-56 truncate text-sm text-muted-foreground lg:block">
				{term.name} · {term.state}
			</p>
		{/if}
		<Tooltip.Root>
			<Tooltip.Trigger>
				{#snippet child({ props })}
					<a
						{...props}
						href={resolve("admin#failed-notices")}
						class="relative inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-colors motion-safe:duration-150"
						aria-label={`Failed notices: ${failedNotices}`}
					>
						<HugeiconsIcon icon={BellIcon} class="size-5" aria-hidden="true" />
						{#if failedNotices > 0}
							<span
								class="absolute -top-0.5 -end-0.5 grid min-size-5 place-items-center rounded-full bg-destructive px-1 text-[0.65rem] font-semibold text-destructive-foreground"
							>
								{failedNotices}
							</span>
						{/if}
					</a>
				{/snippet}
			</Tooltip.Trigger>
			<Tooltip.Portal>
				<Tooltip.Content side="bottom">Failed notices: {failedNotices}</Tooltip.Content>
			</Tooltip.Portal>
		</Tooltip.Root>
	{/snippet}

	{#snippet afterHeader()}
		<AppFlash
			class="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 lg:px-8"
			{flash}
		/>
	{/snippet}

	{@render children()}
</AppShell>
