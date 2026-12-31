<script lang="ts">
	import type { Snippet } from "svelte";

	import AppBrand from "./app-brand.svelte";
	import AppNav from "./app-nav.svelte";
	import type { AppNavGroup } from "./types.ts";

	interface Props {
		brandSubtitle: string;
		collapsed: boolean;
		footer: Snippet<[boolean]>;
		navAriaLabel: string;
		navigation: readonly AppNavGroup[];
		onNavigate?: (() => void) | undefined;
	}

	let {
		brandSubtitle,
		collapsed,
		footer,
		navAriaLabel,
		navigation,
		onNavigate,
	}: Props = $props();
</script>

<div
	class="flex h-16 shrink-0 items-center border-b border-border {collapsed
		? 'justify-center px-0'
		: 'px-4'}"
>
	<AppBrand description={brandSubtitle} logoOnly={collapsed} size="md" />
</div>

<AppNav ariaLabel={navAriaLabel} {collapsed} groups={navigation} {onNavigate} />

<div class="border-t border-border px-3 py-3">
	{@render footer(collapsed)}
</div>
