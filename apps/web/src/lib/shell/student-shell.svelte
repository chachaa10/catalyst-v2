<script lang="ts">
	import { resolve } from "$app/paths";
	import { navigating, page } from "$app/state";
	import BellIcon from "@hugeicons/core-free-icons/BellIcon";
	import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { Snippet } from "svelte";

	import PageSkeleton from "#lib/components/shared/page-skeleton.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as Tooltip from "#lib/components/ui/tooltip/index.js";
	import type { ActionFeedback } from "#lib/feedback/action-toast-message.ts";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { roleBreadcrumbs } from "#lib/navigation/role-breadcrumbs.ts";
	import {
		accountUtilities,
		roleLabels,
	} from "#lib/navigation/work-nav.ts";
	import { navigationGroupsFor } from "#lib/navigation/work-nav-icons.ts";

	import AppAccountMenu from "./app-account-menu.svelte";
	import AppFlash from "./app-flash.svelte";
	import AppShell from "./app-shell.svelte";

	interface Props {
		account: { email: string; name: string };
		children: Snippet;
		flash?: ActionFeedback | null | undefined;
		graduated: boolean;
		unreadNotices: number;
	}

	let { account, children, flash, graduated, unreadNotices }: Props = $props();

	const pathname = $derived(page.url.pathname);
	const onboarding = $derived(pathname.startsWith("/student/onboarding"));
	const breadcrumbs = $derived(roleBreadcrumbs("student", pathname));

	const navigation = $derived(
		navigationGroupsFor("student", pathname, { graduated })
	);

	const accountLinks = $derived(accountUtilities("student", { graduated }));
	const roleLabel = roleLabels.student;
</script>

<svelte:head>
	<title>{breadcrumbs.at(-1)?.label ?? "Home"} · Student · Catalyst</title>
</svelte:head>

{#if onboarding}
	<div class="min-h-svh bg-background text-foreground">
		{#if navigating.to !== null && navigating.to.url.pathname !== page.url.pathname}
			<div class="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
				<PageSkeleton label="Loading page" />
			</div>
		{:else}
			<svelte:boundary>
				{#snippet pending()}
					<div class="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
						<PageSkeleton label="Loading page" />
					</div>
				{/snippet}
				{#snippet failed()}
					<p
						role="alert"
						class="mx-auto max-w-6xl px-4 py-6 text-sm text-state-danger-ink sm:px-6"
					>
						This page could not load. Refresh and try again.
					</p>
				{/snippet}
				{#key page.url.pathname}
					{@render children()}
				{/key}
			</svelte:boundary>
		{/if}
	</div>
{:else}
	<AppShell
		brandSubtitle="Student portal"
		{breadcrumbs}
		contentId="student-content"
		mobileNavDescription="Student sections and account menu."
		mobileNavTitle="Student navigation"
		navAriaLabel="Student sections"
		navigation={navigation}
		{roleLabel}
		shellClass="min-h-svh"
		sidebarAriaLabel="Student navigation"
	>
		{#snippet footer(collapsed)}
			<AppAccountMenu
				{accountLinks}
				{collapsed}
				email={account.email}
				name={account.name}
			/>
		{/snippet}

		{#snippet headerActions()}
			<Tooltip.Root>
				<Tooltip.Trigger>
					{#snippet child({ props })}
						<a
							{...props}
							href={resolve(toAppPath("/student/inbox"))}
							class="relative inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
							aria-label="Inbox"
							aria-current={pathname.startsWith("/student/inbox") ? "page" : undefined}
						>
							<HugeiconsIcon icon={InboxIcon} class="size-5" aria-hidden="true" />
						</a>
					{/snippet}
				</Tooltip.Trigger>
				<Tooltip.Portal>
					<Tooltip.Content side="bottom">Inbox</Tooltip.Content>
				</Tooltip.Portal>
			</Tooltip.Root>
			<Tooltip.Root>
				<Tooltip.Trigger>
					{#snippet child({ props })}
						<a
							{...props}
							href={resolve(toAppPath("/student/notifications"))}
							class="relative inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
							aria-label={unreadNotices > 0
								? `Notifications, ${unreadNotices} unread`
								: "Notifications"}
							aria-current={pathname.startsWith("/student/notifications")
								? "page"
								: undefined}
						>
							<HugeiconsIcon icon={BellIcon} class="size-5" aria-hidden="true" />
							{#if unreadNotices > 0}
								<span
									class="absolute end-1 top-1 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[0.65rem] font-semibold text-primary-foreground"
									aria-hidden="true"
								>
									{unreadNotices}
								</span>
							{/if}
						</a>
					{/snippet}
				</Tooltip.Trigger>
				<Tooltip.Portal>
					<Tooltip.Content side="bottom">
						{unreadNotices > 0 ? `Notifications, ${unreadNotices} unread` : "Notifications"}
					</Tooltip.Content>
				</Tooltip.Portal>
			</Tooltip.Root>
		{/snippet}

		{#snippet afterHeader()}
			<AppFlash
				class="w-full px-4 pt-4 sm:px-6 lg:px-8"
				{flash}
			/>
		{/snippet}

		{#snippet beforeContent()}
			{#if graduated}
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
