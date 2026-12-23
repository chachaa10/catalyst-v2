<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { navigating, page } from "$app/state";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Sheet from "#lib/components/ui/sheet/index.js";
	import { Toaster } from "#lib/components/ui/sonner/index.js";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import BellIcon from "@hugeicons/core-free-icons/BellIcon";
	import LogOutIcon from "@hugeicons/core-free-icons/LogOutIcon";
	import Menu01Icon from "@hugeicons/core-free-icons/Menu01Icon";
	import Moon01Icon from "@hugeicons/core-free-icons/Moon01Icon";
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { ModeWatcher, mode, toggleMode } from "mode-watcher";
	import type { Snippet } from "svelte";

	import { buildBreadcrumbs, groupForPath } from "#lib/admin/navigation.ts";
	import { adminPageIcon } from "#lib/admin/page-icons.ts";
	import { actionToast } from "#lib/feedback/action-toast.ts";
	import { accountPathsFor, workSections } from "#lib/navigation/work-nav.ts";
	import { settle } from "#lib/settle.ts";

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
	const accountPaths = accountPathsFor("admin");

	const navModel = $derived(
		sections.map((section) => ({
			id: section.id,
			label: section.label,
			pages: section.pages.map((item) => ({
				href: item.href,
				icon: adminPageIcon(item.href),
				label: item.label,
			})),
		})),
	);

	const displayName = $derived(data.user.name || data.user.email.split("@")[0] || "Admin");

	let mobileNavOpen = $state(false);
	let busySignOut = $state(false);

	const isActive = (href: string) => {
		if (href === "/admin") {
			return pathname === "/admin";
		}

		return pathname === href || pathname.startsWith(`${href}/`);
	};

	$effect(() => {
		if (pathname) {
			mobileNavOpen = false;
		}
	});

	let firedFlashKey = $state("");
	let dismissedFlashKey = $state("");

	const flashKey = $derived(data.flash ? JSON.stringify(data.flash) : "");
	const flashChanges = $derived(data.flash?.changes ?? []);

	const showChangesAlert = $derived(
		data.flash !== null &&
		flashKey !== dismissedFlashKey &&
		data.flash.surface === "alert",
	);

	$effect(() => {
		const { flash } = data;

		if (flash === null || flash.surface === "alert" || flashKey === firedFlashKey) {
			return;
		}

		firedFlashKey = flashKey;
		actionToast(flash);
	});
</script>

{#snippet brand()}
	<img src="/catalyst-logo.png" alt="" class="size-11 shrink-0 object-contain" />
	<div class="min-w-0">
		<p class="text-xl leading-6 font-bold">Catalyst</p>
		<p class="truncate text-xs leading-4 text-muted-foreground">Admin workspace</p>
	</div>
{/snippet}

{#snippet navLinks()}
	{#each navModel as section, sectionIndex (section.id)}
		<div
			data-group={section.id}
			class={sectionIndex === 0 ? "admin-nav-group" : "admin-nav-group mt-3"}
		>
			{#if section.id !== "home"}
				<p
					class="px-2 pb-1.5 text-[11px] leading-4 font-semibold tracking-[0.08em] text-muted-foreground uppercase"
				>
					{section.label}
				</p>
			{/if}
			<ul class="flex flex-col gap-0.5">
				{#each section.pages as item (item.href)}
					<li>
						<a
							href={resolve(toAppPath(item.href))}
							aria-current={isActive(item.href) ? "page" : undefined}
							onclick={() => {
								mobileNavOpen = false;
							}}
							class="flex h-11 items-center gap-2 rounded-[8px] px-2.5 text-sm no-underline lg:h-[35px] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 {isActive(
								item.href,
							)
								? 'bg-(--admin-group-soft) font-semibold text-(color:--admin-group-ink)'
								: 'text-muted-foreground hover:bg-(--admin-group-soft)/45 hover:text-foreground'} motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out"
						>
							<span
								aria-hidden="true"
								class="grid size-6 shrink-0 place-items-center rounded-[8px] {isActive(
									item.href,
								)
									? 'text-(color:--admin-group-ink)'
									: 'bg-[var(--admin-group-soft)] text-[var(--admin-group-ink)]'}"
							>
								<HugeiconsIcon icon={item.icon} class="size-4" />
							</span>
							{item.label}
						</a>
					</li>
				{/each}
			</ul>
		</div>
	{/each}
{/snippet}

{#snippet userFooter()}
	<p class="truncate text-sm font-medium">{displayName}</p>
	<p class="truncate text-xs text-muted-foreground">{data.user.email}</p>
	<div class="mt-2 flex flex-col gap-1">
		<a
			href={resolve(toAppPath(accountPaths.profile))}
			class="rounded-md px-2 py-1.5 text-sm font-medium text-state-info-ink hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
		>
			Profile
		</a>
		<a
			href={resolve(toAppPath(accountPaths.security))}
			class="rounded-md px-2 py-1.5 text-sm font-medium text-state-info-ink hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
		>
			Account security
		</a>
	</div>
	<form
		novalidate
		method="POST"
		action="/logout"
		use:enhance={() => {
			busySignOut = true;

			return async ({ update }) => {
				const outcome = await settle(() => update());
				busySignOut = false;

				if (!outcome.ok) {
					throw outcome.error;
				}
			};
		}}
		class="mt-2"
	>
		<Button
			type="submit"
			variant="outline"
			class="w-full justify-start"
			aria-label="Sign out"
			disabled={busySignOut}
			aria-busy={busySignOut}
		>
			<HugeiconsIcon icon={LogOutIcon} class="size-4" aria-hidden="true" />
			<span>{busySignOut ? "Signing out…" : "Sign out"}</span>
		</Button>
	</form>
{/snippet}

<svelte:head>
	<title>{pathname === "/admin" ? "Admin workspace" : (crumbs.at(-1)?.label ?? "Admin")} · Catalyst</title>
</svelte:head>

<ModeWatcher />

<Toaster position="bottom-right" richColors closeButton />

<div
	class="admin-shell min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[244px_minmax(0,1fr)]"
	data-group={group}
>
	{#if navigating.to}
		<div
			class="fixed inset-x-0 top-0 z-50 h-0.5 bg-primary motion-safe:animate-pulse"
			aria-hidden="true"
		></div>
	{/if}

	<a
		href="#admin-content"
		class="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:border focus:border-border focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
	>
		Skip to content
	</a>

	<aside
		class="sticky top-0 hidden h-svh flex-col border-e border-border bg-card lg:flex"
		aria-label="Admin"
	>
		<div class="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4">
			{@render brand()}
		</div>

		<nav class="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-4" aria-label="Admin sections">
			{@render navLinks()}
		</nav>

		<div class="border-t border-border px-4 py-3">
			{@render userFooter()}
		</div>
	</aside>

	<div class="min-w-0">
		<header class="sticky top-0 z-40 h-14 border-b border-border bg-card">
			<div class="flex h-full items-center gap-3 px-[18px] lg:px-5">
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
						class="flex w-[244px] max-w-[85vw] flex-col gap-0 bg-card p-0 text-card-foreground"
					>
						<Sheet.Header class="sr-only">
							<Sheet.Title>Admin navigation</Sheet.Title>
							<Sheet.Description>Admin sections and sign out.</Sheet.Description>
						</Sheet.Header>
						<div class="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4 pr-12">
							{@render brand()}
						</div>
						<nav class="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-4" aria-label="Admin sections">
							{@render navLinks()}
						</nav>
						<div class="border-t border-border px-4 py-3">
							{@render userFooter()}
						</div>
					</Sheet.Content>
				</Sheet.Root>

				<nav aria-label="Breadcrumb" class="min-w-0 flex-1">
					<ol class="flex min-w-0 items-center gap-1.5 overflow-hidden text-sm whitespace-nowrap text-muted-foreground">
						{#each crumbs as crumb, index (index)}
							<li class="flex min-w-0 items-center gap-1.5">
								{#if index > 0}
									<HugeiconsIcon icon={ArrowRight01Icon} class="size-4 shrink-0 rtl:rotate-180" aria-hidden="true" />
								{/if}
								{#if index === crumbs.length - 1}
									<span aria-current="page" class="truncate font-semibold text-foreground">{crumb.label}</span>
								{:else if crumb.href}
									<a
										href={resolve(toAppPath(crumb.href))}
										class="inline-flex h-11 max-w-40 items-center truncate rounded-md underline decoration-transparent underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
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

				<div class="ms-auto flex shrink-0 items-center gap-2">
					{#if data.term}
						<p class="hidden max-w-56 truncate text-sm text-muted-foreground md:block">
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
					<Button
						type="button"
						variant="outline"
						size="icon"
						onclick={toggleMode}
						aria-label={mode.current === "dark" ? "Switch to light theme" : "Switch to dark theme"}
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
			<div class="px-[18px] pt-4 lg:px-5">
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
							{#if data.flash.surface === "alert" && flashChanges.length === 1}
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

		<main id="admin-content" class="w-full min-w-0">
			<div class="admin-page-surface">
				{#key pathname}
					<div class="admin-page-entry">
						{@render children()}
					</div>
				{/key}
			</div>
		</main>
	</div>
</div>
