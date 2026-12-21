<script lang="ts">
	import type { Component } from "svelte";

	import type {
		DesignSystemCatalogModel,
		DemoSnippet,
		HeadSnippet,
	} from "@/lib/features/design-system/model.svelte.js";

	type SectionComponent = Component<{
		demo: DemoSnippet;
		head: HeadSnippet;
		model: DesignSystemCatalogModel;
	}>;

	let {
		anchorId,
		load,
		demo,
		head,
		model = $bindable(),
	}: {
		anchorId: string;
		load: () => Promise<{ default: SectionComponent }>;
		demo: DemoSnippet;
		head: HeadSnippet;
		model: DesignSystemCatalogModel;
	} = $props();

	let Loaded = $state.raw<SectionComponent | null>(null);

	const watch = (node: HTMLElement) => {
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					observer.disconnect();
					void load().then((mod) => {
						Loaded = mod.default;

						return mod;
					});
				}
			},
			{ rootMargin: "0px 0px 200% 0px" }
		);

		observer.observe(node);

		return { destroy: () => observer.disconnect() };
	};
</script>

{#if Loaded}
	<Loaded bind:model {demo} {head} />
{:else}
	<div id={anchorId} class="min-h-24 scroll-mt-36" use:watch></div>
{/if}
