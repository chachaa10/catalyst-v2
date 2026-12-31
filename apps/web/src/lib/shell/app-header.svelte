<script lang="ts">
	import { page } from "$app/state";
	import Menu01Icon from "@hugeicons/core-free-icons/Menu01Icon";
	import PanelLeftCloseIcon from "@hugeicons/core-free-icons/PanelLeftCloseIcon";
	import PanelLeftOpenIcon from "@hugeicons/core-free-icons/PanelLeftOpenIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { Snippet } from "svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import * as Sheet from "#lib/components/ui/sheet/index.js";

	import AppBreadcrumbs from "./app-breadcrumbs.svelte";
	import AppSidebar from "./app-sidebar.svelte";
	import { SIDEBAR_WIDTH } from "./constants.ts";
	import ThemeToggle from "./theme-toggle.svelte";
	import type { AppBreadcrumb, AppNavGroup } from "./types.ts";

	interface Props {
		brandSubtitle: string;
		breadcrumbs: readonly AppBreadcrumb[];
		footer: Snippet<[boolean]>;
		headerActions?: Snippet | undefined;
		mobileNavDescription: string;
		mobileNavTitle: string;
		navAriaLabel: string;
		navigation: readonly AppNavGroup[];
		onToggleSidebar: () => void;
		roleLabel: string;
		sidebarCollapsed: boolean;
	}

	let {
		brandSubtitle,
		breadcrumbs,
		footer,
		headerActions,
		mobileNavDescription,
		mobileNavTitle,
		navAriaLabel,
		navigation,
		onToggleSidebar,
		roleLabel,
		sidebarCollapsed,
	}: Props = $props();

	let mobileNavOpen = $state(false);
	const pathname = $derived(page.url.pathname);

	$effect(() => {
		if (pathname) {
			mobileNavOpen = false;
		}
	});
</script>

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
				<AppSidebar
					{brandSubtitle}
					collapsed={false}
					{footer}
					{navAriaLabel}
					{navigation}
					onNavigate={() => {
						mobileNavOpen = false;
					}}
				/>
			</Sheet.Content>
		</Sheet.Root>

		<Button
			type="button"
			variant="ghost"
			size="icon"
			class="hidden size-11 shrink-0 lg:inline-flex"
			aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
			aria-pressed={sidebarCollapsed}
			onclick={onToggleSidebar}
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
