<script lang="ts">
	import { enhance } from "$app/forms";
	import { navigating, page } from "$app/state";
	import { Button } from "#lib/components/ui/button/index.js";
	import Bell from "@lucide/svelte/icons/bell";
	import ChevronRight from "@lucide/svelte/icons/chevron-right";
	import LogOut from "@lucide/svelte/icons/log-out";
	import type { Snippet } from "svelte";

	import { buildBreadcrumbs, groupForPath } from "#lib/admin/navigation.ts";
	import { adminPageIcon } from "#lib/admin/page-icons.ts";
	import { workSections } from "#lib/navigation/work-nav.ts";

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
</script>

<svelte:head>
	<title>{pathname === "/admin" ? "Admin workspace" : (crumbs.at(-1)?.label ?? "Admin")} · Catalyst</title>
</svelte:head>

<div class="min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[16rem_1fr]" data-group={group}>
	{#if navigating.to}
		<div class="fixed inset-x-0 top-0 z-50 h-0.5 animate-pulse bg-primary" aria-hidden="true"></div>
	{/if}

	<a
		href="#admin-content"
		class="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:border focus:border-border focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
	>
		Skip to content
	</a>

	<aside
		class="sticky top-0 hidden max-h-screen flex-col border-e border-border bg-card lg:flex"
		aria-label="Admin"
	>
		<div class="flex items-center gap-3 border-b border-border px-4 py-4">
			<span
				class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary font-semibold text-primary-foreground"
				aria-hidden="true">C</span
			>
			<div class="min-w-0">
				<p class="font-semibold">Catalyst</p>
				<p class="truncate text-xs text-muted-foreground">Admin workspace</p>
			</div>
		</div>

		<nav class="flex-1 overflow-y-auto px-3 py-4" aria-label="Admin sections">
			{#each navModel as section (section.id)}
				<p class="px-2 pt-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase first:pt-0">
					{section.label}
				</p>
				<ul class="flex flex-col gap-0.5">
					{#each section.pages as item (item.href)}
						<li>
							<a
								href={item.href}
								aria-current={pathname === item.href ? "page" : undefined}
								class="flex min-h-11 items-center gap-2 rounded-md px-2 text-sm no-underline {pathname ===
								item.href
									? 'bg-muted font-medium text-foreground'
									: 'text-muted-foreground hover:bg-muted hover:text-foreground'}"
							>
								<item.icon class="size-4 shrink-0" aria-hidden="true" />
								{item.label}
							</a>
						</li>
					{/each}
				</ul>
			{/each}
		</nav>

		<div class="border-t border-border px-4 py-3">
			<p class="truncate text-sm font-medium">{displayName}</p>
			<p class="truncate text-xs text-muted-foreground">{data.user.email}</p>
			<form method="POST" action="/logout" use:enhance class="mt-2">
				<Button type="submit" variant="outline" aria-label="Sign out">
					<LogOut class="size-4" aria-hidden="true" />
					<span>Sign out</span>
				</Button>
			</form>
		</div>
	</aside>

	<div class="min-w-0">
		<header class="border-b border-border bg-card px-4 py-3 sm:px-6">
			<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
				<div class="flex min-w-0 flex-1 items-center gap-3 lg:hidden">
					<span
						class="grid size-8 shrink-0 place-items-center rounded-lg bg-primary font-semibold text-primary-foreground"
						aria-hidden="true">C</span
					>
					<p class="font-semibold">Catalyst admin</p>
				</div>
				<nav aria-label="Breadcrumb" class="order-last w-full min-w-0 lg:order-none lg:w-auto lg:flex-1">
					<ol class="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
						{#each crumbs as crumb, index (index)}
							<li class="flex min-w-0 items-center gap-1.5">
								{#if index > 0}
									<ChevronRight class="size-4 shrink-0 rtl:rotate-180" aria-hidden="true" />
								{/if}
								{#if index === crumbs.length - 1}
									<span aria-current="page" class="font-semibold text-foreground">{crumb.label}</span>
								{:else if crumb.href}
									<a
										href={crumb.href}
										class="inline-flex min-h-11 items-center rounded-md underline decoration-transparent underline-offset-4 hover:decoration-current"
									>
										{crumb.label}
									</a>
								{:else}
									<span>{crumb.label}</span>
								{/if}
							</li>
						{/each}
					</ol>
				</nav>
				<div class="ms-auto flex items-center gap-3">
					{#if data.term}
						<p class="hidden text-sm text-muted-foreground md:block">
							{data.term.name} · {data.term.state}
						</p>
					{/if}
					<a
						href="/admin#failed-notices"
						class="relative inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground"
						aria-label={`Failed notices: ${data.failedNotices}`}
					>
						<Bell class="size-5" aria-hidden="true" />
						{#if data.failedNotices > 0}
							<span
								class="absolute -top-0.5 -end-0.5 grid min-size-5 place-items-center rounded-full bg-destructive px-1 text-[0.65rem] font-semibold text-destructive-foreground"
							>
								{data.failedNotices}
							</span>
						{/if}
						<span class="hidden sm:inline">Notices</span>
					</a>
				</div>
			</div>

			<nav class="mt-2 flex gap-1 overflow-x-auto lg:hidden" aria-label="Admin sections">
				{#each navModel as section (section.id)}
					{#each section.pages as item (item.href)}
						<a
							href={item.href}
							aria-current={pathname === item.href ? "page" : undefined}
							class="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md px-3 text-sm whitespace-nowrap no-underline {pathname ===
							item.href
								? 'bg-muted font-medium text-foreground'
								: 'text-muted-foreground hover:text-foreground'}"
						>
							<item.icon class="size-4" aria-hidden="true" />
							{item.label}
						</a>
					{/each}
				{/each}
			</nav>
		</header>

		{#if data.flash}
			<p
				class="border-b border-state-success-ink/30 bg-state-success-soft px-4 py-3 text-sm text-state-success-ink sm:px-6"
				role="status"
			>
				{data.flash}
			</p>
		{/if}

		<main id="admin-content" class="mx-auto w-full max-w-[75rem] px-4 py-6 sm:px-6">
			{@render children()}
		</main>
	</div>
</div>
