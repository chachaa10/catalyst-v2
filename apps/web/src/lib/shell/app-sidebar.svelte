<script lang="ts">
	import type { Snippet } from "svelte";

	import AppNav from "./app-nav.svelte";
	import SidebarToggle from "./sidebar-toggle.svelte";
	import type { AppNavGroup } from "./types.ts";

	interface Props {
		brandSubtitle: string;
		collapsed: boolean;
		footer: Snippet<[boolean]>;
		navAriaLabel: string;
		navigation: readonly AppNavGroup[];
		onNavigate?: (() => void) | undefined;
		onToggleSidebar?: (() => void) | undefined;
	}

	let {
		brandSubtitle,
		collapsed,
		footer,
		navAriaLabel,
		navigation,
		onNavigate,
		onToggleSidebar,
	}: Props = $props();
</script>

<div
	class="flex min-h-0 flex-1 flex-col"
	data-state={collapsed ? "collapsed" : "expanded"}
>
	<div
		class="sidebar-head-row flex h-16 shrink-0 items-center gap-2 border-b border-border {collapsed
			? 'justify-center px-2'
			: 'px-4'}"
	>
		<img
			src="/catalyst-logo.png"
			alt="Catalyst"
			class="brand-logo size-9 shrink-0 object-contain"
		/>
		<div class="sidebar-brand-text min-w-0 flex-1">
			<p class="truncate text-sm leading-5 font-semibold">Catalyst</p>
			<p class="truncate text-xs leading-4 text-muted-foreground">{brandSubtitle}</p>
		</div>
		{#if onToggleSidebar !== undefined}
			<SidebarToggle {collapsed} onToggle={onToggleSidebar} />
		{/if}
	</div>

	<AppNav ariaLabel={navAriaLabel} {collapsed} groups={navigation} {onNavigate} />

	<div class="border-t border-border px-3 py-3">
		{@render footer(collapsed)}
	</div>
</div>