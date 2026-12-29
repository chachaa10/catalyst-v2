<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import BellIcon from "@hugeicons/core-free-icons/Notification01Icon";
	import ChevronDownIcon from "@hugeicons/core-free-icons/ChevronDownIcon";
	import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
	import LogoutIcon from "@hugeicons/core-free-icons/Logout01Icon";
	import Menu01Icon from "@hugeicons/core-free-icons/Menu01Icon";
	import Moon01Icon from "@hugeicons/core-free-icons/Moon01Icon";
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { navigating, page } from "$app/state";
	import { goto } from "$app/navigation";
	import { ModeWatcher, mode, toggleMode } from "mode-watcher";
	import type { Snippet } from "svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.js";
	import * as Sheet from "#lib/components/ui/sheet/index.js";
	import { Toaster } from "#lib/components/ui/sonner/index.js";
	import { actionToast } from "#lib/feedback/action-toast.ts";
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

	const {navigation,accountLinks}=$derived(studentNavigation(Boolean(data.actor.graduated)));
 const pathname = $derived(page.url.pathname);
	const onboarding = $derived(pathname.startsWith("/student/onboarding"));
	const crumbs = $derived(studentBreadcrumbs(pathname));
	const activeItem = $derived(activeStudentNav(pathname));

	let mobileNavOpen = $state(false);

	const displayName = $derived(
		data.account.name || data.account.email.split("@")[0] || "Student"
	);

	const initials = $derived(
		displayName
			.split(/\s+/u)
			.filter(Boolean)
			.slice(0, 2)
			.map((part) => part.charAt(0).toUpperCase())
			.join("") || "S"
	);

	$effect(() => {
		if (pathname) {
			mobileNavOpen = false;
		}
	});

	const isActive = (id: string) => activeItem?.id === id;

	let firedFlashKey = $state("");
	let dismissedFlashKey = $state("");

	const flashKey = $derived(data.flash ? JSON.stringify(data.flash) : "");
	const flashChanges = $derived(data.flash?.changes ?? []);

	const showChangesAlert = $derived(
		data.flash !== null &&
			data.flash !== undefined &&
			flashKey !== dismissedFlashKey &&
			data.flash.surface === "alert"
	);

	$effect(() => {
		const { flash } = data;

		if (!flash || flash.surface === "alert" || flashKey === firedFlashKey) {
			return;
		}

		firedFlashKey = flashKey;
		actionToast(flash);
	});

	const signOut = () => {
		const form = document.querySelector("#student-signout-form");

		if (form instanceof HTMLFormElement) {
			form.requestSubmit();
		}
	};
</script>

<svelte:head>
	<title>{crumbs.at(-1)?.label ?? "Home"} · Student · Catalyst</title>
</svelte:head>

<ModeWatcher />
<Toaster position="bottom-right" richColors closeButton />

<form id="student-signout-form" method="POST" action="/logout" hidden></form>

{#snippet brand()}
	<img src="/catalyst-logo.png" alt="" class="size-10 shrink-0 object-contain" />
	<div class="min-w-0">
		<p class="text-base leading-5 font-bold">Catalyst</p>
		<p class="truncate text-xs leading-4 text-muted-foreground">Student portal</p>
	</div>
{/snippet}

{#snippet navLinks()}
	{#each navigation as group, groupIndex (group.label ?? "home")}
		<div class={groupIndex === 0 ? "" : "mt-3"}>
			{#if group.label}
				<p
					class="px-3 pb-1.5 text-[11px] leading-4 font-semibold tracking-[0.08em] text-muted-foreground uppercase"
				>
					{group.label}
				</p>
			{/if}
			<ul class="flex flex-col gap-0.5">
				{#each group.items as entry (entry.id)}
					<li>
						<a
							href={resolve(toAppPath(entry.href))}
							aria-current={isActive(entry.id) ? "page" : undefined}
							class="relative flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm no-underline outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 {isActive(
								entry.id
							)
								? 'bg-primary/5 font-semibold text-foreground'
								: 'text-muted-foreground hover:bg-muted hover:text-foreground'}"
						>
							<span
								aria-hidden="true"
								class="absolute inset-y-1.5 start-0 w-[3px] rounded-full {isActive(
									entry.id
								)
									? 'bg-primary'
									: 'bg-transparent'}"
							></span>
							<HugeiconsIcon
								icon={entry.icon}
								class="size-4 shrink-0 {isActive(entry.id)
									? 'text-primary'
									: 'text-muted-foreground'}"
								aria-hidden="true"
							/>
							<span class="truncate">{entry.label}</span>
						</a>
					</li>
				{/each}
			</ul>
		</div>
	{/each}
{/snippet}

{#snippet accountMenu()}
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<Button
					variant="ghost"
					class="h-auto w-full justify-start gap-2 px-2 py-2 text-start"
					aria-label="Account menu"
					{...props}
				>
					<span
						class="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
						aria-hidden="true"
					>
						{initials}
					</span>
					<span class="min-w-0 flex-1">
						<span class="block truncate text-sm font-medium">{displayName}</span>
						<span class="block truncate text-xs text-muted-foreground">
							{data.account.email}
						</span>
					</span>
					<HugeiconsIcon
						icon={ChevronDownIcon}
						class="size-4 shrink-0 text-muted-foreground"
						aria-hidden="true"
					/>
				</Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content side="top" align="start" class="w-64">
			<DropdownMenu.Label>{displayName}</DropdownMenu.Label>
			<DropdownMenu.Separator />
			{#each accountLinks as link (link.href)}
				<DropdownMenu.Item onSelect={() => goto(resolve(toAppPath(link.href)))}>
					{link.label}
				</DropdownMenu.Item>
			{/each}
			<DropdownMenu.Separator />
			<DropdownMenu.Item onSelect={signOut} class="text-destructive">
				<HugeiconsIcon icon={LogoutIcon} class="size-4" aria-hidden="true" />
				Sign out
			</DropdownMenu.Item>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
{/snippet}

{#if onboarding}
	<div class="min-h-svh bg-background text-foreground">
		{@render children()}
	</div>
{:else}
	<div
		class="min-h-svh bg-background text-foreground lg:grid lg:grid-cols-[248px_minmax(0,1fr)]"
	>
		{#if navigating.to}
			<div
				class="fixed inset-x-0 top-0 z-50 h-0.5 bg-primary motion-safe:animate-pulse"
				aria-hidden="true"
			></div>
		{/if}

		<a
			href={resolve(toAppPath("#student-content"))}
			class="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:border focus:border-border focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
		>
			Skip to content
		</a>

		<aside
			class="sticky top-0 hidden h-svh flex-col border-e border-border bg-sidebar lg:flex"
			aria-label="Student navigation"
		>
			<div class="flex h-16 shrink-0 items-center gap-3 border-b border-border px-4">
				{@render brand()}
			</div>
			<nav class="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-4" aria-label="Student sections">
				{@render navLinks()}
			</nav>
			<div class="border-t border-border px-2 py-3">
				{@render accountMenu()}
			</div>
		</aside>

		<div class="min-w-0">
			<header class="sticky top-0 z-30 h-16 border-b border-border bg-background/95 backdrop-blur">
				<div class="flex h-full items-center gap-3 px-4 sm:px-6">
					<Sheet.Root bind:open={mobileNavOpen}>
						<Sheet.Trigger>
							{#snippet child({ props })}
								<Button
									variant="ghost"
									size="icon"
									class="size-11 shrink-0 lg:hidden"
									{...props}
									aria-label="Open navigation"
								>
									<HugeiconsIcon icon={Menu01Icon} class="size-5" aria-hidden="true" />
								</Button>
							{/snippet}
						</Sheet.Trigger>
						<Sheet.Content
							side="left"
							class="flex w-[248px] max-w-[85vw] flex-col gap-0 bg-sidebar p-0 text-sidebar-foreground"
						>
							<Sheet.Header class="sr-only">
								<Sheet.Title>Student navigation</Sheet.Title>
								<Sheet.Description>Student sections and account menu.</Sheet.Description>
							</Sheet.Header>
							<div class="flex h-16 shrink-0 items-center gap-3 border-b border-border px-4 pr-12">
								{@render brand()}
							</div>
							<nav class="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-4" aria-label="Student sections">
								{@render navLinks()}
							</nav>
							<div class="border-t border-border px-2 py-3">
								{@render accountMenu()}
							</div>
						</Sheet.Content>
					</Sheet.Root>

					<nav aria-label="Breadcrumb" class="min-w-0 flex-1">
						<ol
							class="flex min-w-0 items-center gap-1.5 overflow-hidden text-sm whitespace-nowrap text-muted-foreground"
						>
							{#each crumbs as crumb, index (index)}
								<li class="flex min-w-0 items-center gap-1.5">
									{#if index > 0}
										<HugeiconsIcon
											icon={ArrowRight01Icon}
											class="size-4 shrink-0 rtl:rotate-180"
											aria-hidden="true"
										/>
									{/if}
									{#if index === crumbs.length - 1}
										<span aria-current="page" class="truncate font-semibold text-foreground">
											{crumb.label}
										</span>
									{:else if crumb.href}
										<a
											href={resolve(toAppPath(crumb.href))}
											class="inline-flex h-11 max-w-48 items-center truncate rounded-md underline decoration-transparent underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
										>
											{crumb.label}
										</a>
									{:else}
										<span class="truncate">{crumb.label}</span>
									{/if}
								</li>
							{/each}
						</ol>
					</nav>

					<div class="ms-auto flex shrink-0 items-center gap-1">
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
							aria-current={pathname.startsWith("/student/notifications")
								? "page"
								: undefined}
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
						<Button
							type="button"
							variant="ghost"
							size="icon"
							onclick={toggleMode}
							aria-label={mode.current === "dark"
								? "Switch to light theme"
								: "Switch to dark theme"}
							class="size-11 shrink-0 rounded-lg"
						>
							{#if mode.current === "dark"}
								<HugeiconsIcon icon={Sun01Icon} class="size-5" aria-hidden="true" />
							{:else}
								<HugeiconsIcon icon={Moon01Icon} class="size-5" aria-hidden="true" />
							{/if}
						</Button>
					</div>
				</div>
			</header>

			{#if showChangesAlert && data.flash}
				<div class="mx-auto w-full max-w-[1184px] px-4 pt-4 sm:px-8">
					<Alert.Root
						variant={data.flash.tone === "error" || data.flash.tone === "warning"
							? "destructive"
							: "default"}
					>
						<Alert.Title>
							{data.flash.title ?? data.flash.text}
						</Alert.Title>
						<Alert.Description>
							<p>{data.flash.text}</p>
							{#if flashChanges.length > 0}
								{#if flashChanges.length === 1}
									<p>{flashChanges[0]}</p>
								{:else}
									<ul class="list-disc ps-4">
										{#each flashChanges as change (change)}
											<li>{change}</li>
										{/each}
									</ul>
								{/if}
							{/if}
						</Alert.Description>
						<Alert.Action>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onclick={() => {
									dismissedFlashKey = flashKey;
								}}
							>
								Dismiss
							</Button>
						</Alert.Action>
					</Alert.Root>
				</div>
			{/if}

			<main id="student-content" class="mx-auto w-full min-w-0 max-w-[1184px] px-4 py-6 sm:px-8">
				{#if data.actor.graduated}
					<Alert.Root class="mb-4">
						<Alert.Title>Graduate access</Alert.Title>
						<Alert.Description>Your records are read-only. You can download authorized documents, manage account security and request corrections until six months after graduation.</Alert.Description>
					</Alert.Root>
				{/if}
				{@render children()}
			</main>
		</div>
	</div>
{/if}
