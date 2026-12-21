<script lang="ts">
	import type { Snippet } from "svelte";

	import { Toaster } from "#lib/components/ui/sonner/index.js";

	import { DesignSystemCatalogModel } from "@/lib/features/design-system/model.svelte.js";
	import Foundations from "#lib/features/design-system/components/foundations.svelte";
	import Forms from "#lib/features/design-system/components/forms.svelte";
	import LazySection from "#lib/features/design-system/components/lazy-section.svelte";

	let model = $state.raw(new DesignSystemCatalogModel());
</script>

{#snippet head(id: string, title: string, description: string)}
	<div class="mb-4">
		<h2 {id} class="scroll-mt-36 font-serif text-2xl font-semibold tracking-tight">{title}</h2>
		<p class="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
	</div>
{/snippet}

{#snippet demo(label: string, body: Snippet)}
	<div class="rounded-lg border bg-card p-4">
		<p class="mb-3 font-mono text-xs text-muted-foreground">{label}</p>
		{@render body()}
	</div>
{/snippet}

<Toaster />

<div class="mx-auto w-full max-w-6xl px-4 pb-24 pt-2">
	<main class="space-y-16 pt-8">
		<Foundations bind:model {demo} {head} />
		<LazySection
			anchorId="actions"
			load={() => import("#lib/features/design-system/components/actions.svelte")}
			bind:model
			{demo}
			{head}
		/>
		<Forms bind:model {demo} {head} />
		<LazySection
			anchorId="navigation"
			load={() => import("#lib/features/design-system/components/navigation.svelte")}
			bind:model
			{demo}
			{head}
		/>
		<LazySection
			anchorId="overlays"
			load={() => import("#lib/features/design-system/components/overlays.svelte")}
			bind:model
			{demo}
			{head}
		/>
		<LazySection
			anchorId="feedback"
			load={() => import("#lib/features/design-system/components/feedback.svelte")}
			bind:model
			{demo}
			{head}
		/>
		<LazySection
			anchorId="data"
			load={() => import("#lib/features/design-system/components/data.svelte")}
			bind:model
			{demo}
			{head}
		/>
		<LazySection
			anchorId="layout"
			load={() => import("#lib/features/design-system/components/layout.svelte")}
			bind:model
			{demo}
			{head}
		/>
		<LazySection
			anchorId="patterns"
			load={() => import("#lib/features/design-system/components/patterns.svelte")}
			bind:model
			{demo}
			{head}
		/>
		<LazySection
			anchorId="chat"
			load={() => import("#lib/features/design-system/components/chat.svelte")}
			bind:model
			{demo}
			{head}
		/>
	</main>

	<footer class="mt-16 border-t pt-6">
		<p class="font-mono text-xs text-muted-foreground">
			Dev-only route — 404s in production. Preset b1FQgLzTM · nova · neutral · hugeicons · radius 0.625rem ·
			primary #1447e6 light / #193cb8 dark · IBM Plex Sans, Serif, and Mono.
		</p>
	</footer>
</div>
