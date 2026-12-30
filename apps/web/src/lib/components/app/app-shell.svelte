<script lang="ts">
	import { navigating, page } from "$app/state";
	import Menu01Icon from "@hugeicons/core-free-icons/Menu01Icon";
	import PanelLeftCloseIcon from "@hugeicons/core-free-icons/PanelLeftCloseIcon";
	import PanelLeftOpenIcon from "@hugeicons/core-free-icons/PanelLeftOpenIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { onMount } from "svelte";
	import type { Snippet } from "svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import * as Sheet from "#lib/components/ui/sheet/index.js";

	import AppBrand from "./app-brand.svelte";
	import AppBreadcrumbs from "./app-breadcrumbs.svelte";
	import AppNav from "./app-nav.svelte";
	import AppProviders from "./app-providers.svelte";
	import ThemeToggle from "./theme-toggle.svelte";
	import type { AppBreadcrumb, AppNavGroup } from "./types.ts";

	const SIDEBAR_WIDTH = 264;
	const COLLAPSED_WIDTH = 72;
	const COLLAPSED_KEY = "catalyst-sidebar-collapsed";

	interface Props {
		afterHeader?: Snippet | undefined;
		beforeContent?: Snippet | undefined;
		brandSubtitle: string;
		breadcrumbs: readonly AppBreadcrumb[];
		children: Snippet;
		contentClass?: string | undefined;
		contentId: string;
		contentKey?: string | undefined;
		dataGroup?: string | undefined;
		entryClass?: string | undefined;
		footer: Snippet<[boolean]>;
		headerActions?: Snippet | undefined;
		mainClass?: string | undefined;
		mobileNavDescription: string;
		mobileNavTitle: string;
		navAriaLabel: string;
		navigation: readonly AppNavGroup[];
		roleLabel: string;
		shellClass?: string | undefined;
		sidebarAriaLabel: string;
	}

	let {
		afterHeader,
		beforeContent,
		brandSubtitle,
		breadcrumbs,
		children,
		contentClass,
		contentId,
		contentKey,
		dataGroup,
		entryClass,
		footer,
		headerActions,
		mainClass = "mx-auto w-full min-w-0 max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8",
		mobileNavDescription,
		mobileNavTitle,
		navAriaLabel,
		navigation,
		roleLabel,
		shellClass = "min-h-svh",
		sidebarAriaLabel,
	}: Props = $props();

	let mobileNavOpen = $state(false);
	let sidebarCollapsed = $state(false);

	const pathname = $derived(page.url.pathname);

	onMount(() => {
		sidebarCollapsed =
			window.localStorage.getItem(COLLAPSED_KEY) === "1";
	});

	const toggleSidebar = () => {
		sidebarCollapsed = !sidebarCollapsed;
		window.localStorage.setItem(
			COLLAPSED_KEY,
			sidebarCollapsed ? "1" : "0"
		);
	};

	$effect(() => {
		if (pathname) {
			mobileNavOpen = false;
		}
	});
</script>

<AppProviders />

<div
	class="bg-background text-foreground lg:grid lg:grid-cols-[var(--app-sidebar-width)_minmax(0,1fr)] motion-safe:transition-[grid-template-columns] motion-safe:duration-200 motion-safe:ease-out {shellClass}"
	style="--app-sidebar-width: {sidebarCollapsed ? COLLAPSED_WIDTH : SIDEBAR_WIDTH}px"
	data-group={dataGroup}
>
	{#if navigating.to}
		<div
			class="fixed inset-x-0 top-0 z-50 h-0.5 bg-primary motion-safe:animate-pulse"
			aria-hidden="true"
		></div>
	{/if}

	<a
		href="#{contentId}"
		class="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:border focus:border-border focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
	>
		Skip to content
	</a>

	<aside
		class="sticky top-0 hidden h-svh flex-col border-e border-border bg-sidebar text-sidebar-foreground lg:flex"
		aria-label={sidebarAriaLabel}
	>
		<div
			class="flex h-16 shrink-0 items-center border-b border-border {sidebarCollapsed
				? 'justify-center px-0'
				: 'px-4'}"
		>
			<AppBrand
				description={brandSubtitle}
				logoOnly={sidebarCollapsed}
				size="md"
			/>
		</div>

		<AppNav
			ariaLabel={navAriaLabel}
			collapsed={sidebarCollapsed}
			groups={navigation}
			onNavigate={() => {
				mobileNavOpen = false;
			}}
		/>

		<div class="border-t border-border px-3 py-3">
			{@render footer(sidebarCollapsed)}
		</div>
	</aside>

	<div class="min-w-0">
		<header
			class="sticky top-0 z-40 h-16 border-b border-border bg-background/95 backdrop-blur"
		>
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
						class="flex max-w-[85vw] flex-col gap-0 bg-sidebar p-0 text-sidebar-foreground"
						style="width: {SIDEBAR_WIDTH}px"
					>
						<Sheet.Header class="sr-only">
							<Sheet.Title>{mobileNavTitle}</Sheet.Title>
							<Sheet.Description>{mobileNavDescription}</Sheet.Description>
						</Sheet.Header>
						<div
							class="flex h-16 shrink-0 items-center border-b border-border px-4 pr-12"
						>
							<AppBrand description={brandSubtitle} size="md" />
						</div>
						<AppNav
							ariaLabel={navAriaLabel}
							collapsed={false}
							groups={navigation}
							onNavigate={() => {
								mobileNavOpen = false;
							}}
						/>
						<div class="border-t border-border px-3 py-3">
							{@render footer(false)}
						</div>
					</Sheet.Content>
				</Sheet.Root>

				<Button
					type="button"
					variant="ghost"
					size="icon"
					class="hidden size-11 shrink-0 lg:inline-flex"
					aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
					aria-pressed={sidebarCollapsed}
					onclick={toggleSidebar}
				>
					{#if sidebarCollapsed}
						<HugeiconsIcon icon={PanelLeftOpenIcon} class="size-5" aria-hidden="true" />
					{:else}
						<HugeiconsIcon icon={PanelLeftCloseIcon} class="size-5" aria-hidden="true" />
					{/if}
				</Button>

				<AppBreadcrumbs crumbs={breadcrumbs} />

				<div class="ms-auto flex shrink-0 items-center gap-1">
					<span
						class="hidden rounded-full bg-state-info-soft px-2.5 py-1 text-xs font-medium text-state-info-ink md:inline-flex"
					>
						{roleLabel}
					</span>
					{@render headerActions?.()}
					<ThemeToggle variant="ghost" class="size-11 shrink-0 rounded-lg" />
				</div>
			</div>
		</header>

		{@render afterHeader?.()}

		<main id={contentId} class={mainClass}>
			{@render beforeContent?.()}
			{#key contentKey ?? ""}
				{#if contentClass}
					<div class={contentClass}>
						{#if entryClass}
							<div class={entryClass}>{@render children()}</div>
						{:else}
							{@render children()}
						{/if}
					</div>
				{:else if entryClass}
					<div class={entryClass}>{@render children()}</div>
				{:else}
					{@render children()}
				{/if}
			{/key}
		</main>
	</div>
</div>
