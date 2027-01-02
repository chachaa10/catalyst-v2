<script lang="ts">
	import type { Snippet } from "svelte";

	interface Props {
		class?: string | undefined;
		contentId: string;
		dataGroup?: string | undefined;
		main: Snippet;
		navbar: Snippet;
		scrollKey?: string | undefined;
		sidebar: Snippet;
		sidebarAriaLabel: string;
		sidebarWidth: number;
	}

	let {
		class: className = "",
		contentId,
		dataGroup,
		main,
		navbar,
		scrollKey,
		sidebar,
		sidebarAriaLabel,
		sidebarWidth,
	}: Props = $props();

	let scroller: HTMLDivElement | undefined = $state();

	$effect(() => {
		void scrollKey;

		if (scroller !== undefined) {
			scroller.scrollTop = 0;
		}
	});
</script>

<div
	class="fixed inset-0 min-h-svh overflow-hidden bg-background text-foreground lg:grid lg:grid-cols-[var(--app-sidebar-width)_minmax(0,1fr)] motion-safe:transition-[grid-template-columns] motion-safe:duration-200 motion-safe:ease-out print:static print:block print:h-auto print:min-h-0 print:overflow-visible {className}"
	style="--app-sidebar-width: {sidebarWidth}px"
	data-group={dataGroup}
	data-slot="fixed-layout"
>
	<a
		href="#{contentId}"
		class="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:border focus:border-border focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
	>
		Skip to content
	</a>

	<aside
		class="hidden h-full min-h-0 flex-col border-e border-border bg-sidebar text-sidebar-foreground lg:flex print:hidden"
		aria-label={sidebarAriaLabel}
	>
		{@render sidebar()}
	</aside>

	<div
		class="flex h-full min-h-0 min-w-0 flex-col overflow-hidden print:block print:h-auto print:overflow-visible"
	>
		{@render navbar()}

		<div
			bind:this={scroller}
			class="min-h-0 flex-1 overflow-y-auto print:overflow-visible"
			data-slot="layout-scroll"
		>
			{@render main()}
		</div>
	</div>
</div>
