<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import BellIcon from "@hugeicons/core-free-icons/Notification01Icon";
	import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { page } from "$app/state";
	import type { Snippet } from "svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import AppAccountMenu from "#lib/components/app/app-account-menu.svelte";
	import AppFlash from "#lib/components/app/app-flash.svelte";
	import AppProviders from "#lib/components/app/app-providers.svelte";
	import AppShell from "#lib/components/app/app-shell.svelte";
	import type { AppNavGroup } from "#lib/components/app/types.ts";
	import {
		studentNavigation,
		studentBreadcrumbs,
		activeStudentNav,
	} from "#lib/features/student/navigation.ts";

	import type { LayoutData } from "./$types";

	interface Props {
		data: LayoutData;
		children: Snippet;
	}

	let { data, children }: Props = $props();

	const { navigation, accountLinks } = $derived(
		studentNavigation(Boolean(data.actor.graduated))
	);

	const pathname = $derived(page.url.pathname);
	const onboarding = $derived(pathname.startsWith("/student/onboarding"));
	const crumbs = $derived(studentBreadcrumbs(pathname));
	const activeItem = $derived(activeStudentNav(pathname));

	const navModel: readonly AppNavGroup[] = $derived(
		navigation.map((group) => ({
			id: group.label ?? "home",
			label: group.label,
			items: group.items.map((entry) => ({
				active: activeItem?.id === entry.id,
				href: entry.href,
				icon: entry.icon,
				id: entry.id,
				label: entry.label,
			})),
		}))
	);

</script>

<svelte:head>
	<title>{crumbs.at(-1)?.label ?? "Home"} · Student · Catalyst</title>
</svelte:head>

{#if onboarding}
	<AppProviders />
	<div class="min-h-svh bg-background text-foreground">
		{@render children()}
	</div>
{:else}
	<AppShell
		brandSubtitle="Student portal"
		breadcrumbs={crumbs}
		contentId="student-content"
		mobileNavDescription="Student sections and account menu."
		mobileNavTitle="Student navigation"
		navAriaLabel="Student sections"
		navigation={navModel}
		roleLabel="Student"
		shellClass="min-h-svh"
		sidebarAriaLabel="Student navigation"
	>
		{#snippet footer(collapsed)}
			<AppAccountMenu
				{accountLinks}
				{collapsed}
				email={data.account.email}
				name={data.account.name}
			/>
		{/snippet}

		{#snippet headerActions()}
			<a
				href={resolve(toAppPath("/student/inbox"))}
				class="relative inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
				aria-label="Inbox"
				aria-current={pathname.startsWith("/student/inbox") ? "page" : undefined}
			>
				<HugeiconsIcon icon={InboxIcon} class="size-5" aria-hidden="true" />
			</a>
			<a
				href={resolve(toAppPath("/student/notifications"))}
				class="relative inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
				aria-label={data.unreadNotices > 0
					? `Notifications, ${data.unreadNotices} unread`
					: "Notifications"}
				aria-current={pathname.startsWith("/student/notifications") ? "page" : undefined}
			>
				<HugeiconsIcon icon={BellIcon} class="size-5" aria-hidden="true" />
				{#if data.unreadNotices > 0}
					<span
						class="absolute end-1 top-1 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[0.65rem] font-semibold text-primary-foreground"
						aria-hidden="true"
					>
						{data.unreadNotices}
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

		{#snippet beforeContent()}
			{#if data.actor.graduated}
				<Alert.Root class="mb-4">
					<Alert.Title>Graduate access</Alert.Title>
					<Alert.Description>
						Your records are read-only. You can download authorized documents, manage account
						security and request corrections until six months after graduation.
					</Alert.Description>
				</Alert.Root>
			{/if}
		{/snippet}

		{@render children()}
	</AppShell>
{/if}
