<script lang="ts">
	import { navigating, page } from "$app/state";
	import { onMount } from "svelte";
	import type { Snippet } from "svelte";

	import PageSkeleton from "#lib/components/shared/page-skeleton.svelte";
	import AppHeader from "./app-header.svelte";
	import AppMain from "./app-main.svelte";
	import AppSidebar from "./app-sidebar.svelte";
	import { COLLAPSED_KEY, COLLAPSED_WIDTH, SIDEBAR_WIDTH } from "./constants.ts";
	import type { AppBreadcrumb, AppNavGroup } from "./types.ts";

	interface Props {
		afterHeader?: Snippet | undefined;
		beforeContent?: Snippet | undefined;
		brandSubtitle: string;
		breadcrumbs: readonly AppBreadcrumb[];
		children: Snippet;
		contentId: string;
		contentKey?: string | undefined;
		dataGroup?: string | undefined;
		entryClass?: string | undefined;
		footer: Snippet<[boolean]>;
		headerActions?: Snippet | undefined;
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
		contentId,
		contentKey,
		dataGroup,
		entryClass,
		footer,
		headerActions,
		mobileNavDescription,
		mobileNavTitle,
		navAriaLabel,
		navigation,
		roleLabel,
		shellClass = "min-h-svh",
		sidebarAriaLabel,
	}: Props = $props();

	let sidebarCollapsed = $state(false);

	onMount(() => {
		sidebarCollapsed = window.localStorage.getItem(COLLAPSED_KEY) === "1";
	});

	const toggleSidebar = () => {
		sidebarCollapsed = !sidebarCollapsed;
		window.localStorage.setItem(COLLAPSED_KEY, sidebarCollapsed ? "1" : "0");
	};
</script>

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
		<AppSidebar
			{brandSubtitle}
			collapsed={sidebarCollapsed}
			{footer}
			{navAriaLabel}
			{navigation}
			onToggleSidebar={toggleSidebar}
		/>
	</aside>

	<div class="min-w-0">
		<AppHeader
			{brandSubtitle}
			{breadcrumbs}
			{footer}
			{headerActions}
			{mobileNavDescription}
			{mobileNavTitle}
			{navAriaLabel}
			{navigation}
			{roleLabel}
		/>

		{@render afterHeader?.()}

		<AppMain {contentId} {contentKey} {entryClass} {beforeContent}>
			{#if navigating.to !== null && navigating.to.url.pathname !== page.url.pathname}
				<PageSkeleton label="Loading page" />
			{:else}
				<svelte:boundary>
					{#snippet pending()}
						<PageSkeleton label="Loading page" />
					{/snippet}
					{#snippet failed()}
						<p
							role="alert"
							class="rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3.5 text-sm text-state-danger-ink"
						>
							This page could not load. Refresh and try again.
						</p>
					{/snippet}
					{#key page.url.pathname}
						{@render children()}
					{/key}
				</svelte:boundary>
			{/if}
		</AppMain>
	</div>
</div>
