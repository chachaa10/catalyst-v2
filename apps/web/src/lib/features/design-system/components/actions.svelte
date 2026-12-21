<script lang="ts">
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as ButtonGroup from "#lib/components/ui/button-group/index.js";
	import { Toggle } from "#lib/components/ui/toggle/index.js";
	import * as ToggleGroup from "#lib/components/ui/toggle-group/index.js";
	import type { DesignSystemCatalogModel, DemoSnippet, HeadSnippet } from "@/lib/features/design-system/model.svelte.js";

	let { demo, head, model = $bindable() }: { demo: DemoSnippet; head: HeadSnippet; model: DesignSystemCatalogModel } = $props();
</script>

		<section>
			{@render head("actions", "Actions", "Buttons and toggles. Variants and sizes from buttonVariants; toggle state is bindable.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("button — variants", RenderButtonVariants)}
				{@render demo("button — sizes and states", RenderButtonSizes)}
				{@render demo("button-group", RenderButtonGroup)}
				{@render demo("toggle / toggle-group", RenderToggle)}
			</div>
		</section>

		{#snippet RenderButtonVariants()}
			<div class="flex flex-wrap items-center gap-2">
				<Button>Default</Button>
				<Button variant="secondary">Secondary</Button>
				<Button variant="destructive">Destructive</Button>
				<Button variant="outline">Outline</Button>
				<Button variant="ghost">Ghost</Button>
				<Button variant="link">Link</Button>
			</div>
		{/snippet}

		{#snippet RenderButtonSizes()}
			<div class="flex flex-wrap items-center gap-2">
				<Button size="sm">Small</Button>
				<Button size="default">Default</Button>
				<Button size="lg">Large</Button>
				<Button size="icon" aria-label="Icon button"><HugeiconsIcon icon={Sun01Icon} /></Button>
				<Button disabled>Disabled</Button>
			</div>
		{/snippet}

		{#snippet RenderButtonGroup()}
			<div class="flex flex-wrap items-center gap-4">
				<ButtonGroup.Root>
					<Button variant="outline">Left</Button>
					<Button variant="outline">Middle</Button>
					<Button variant="outline">Right</Button>
				</ButtonGroup.Root>
				<ButtonGroup.Root orientation="vertical">
					<Button variant="outline" size="sm">Top</Button>
					<Button variant="outline" size="sm">Bottom</Button>
				</ButtonGroup.Root>
			</div>
		{/snippet}

		{#snippet RenderToggle()}
			<div class="flex flex-wrap items-center gap-4">
				<Toggle bind:pressed={model.togglePressed} variant="outline" aria-label="Toggle italic">
					Italic
				</Toggle>
				<ToggleGroup.Root type="single" bind:value={model.toggleGroupValue}>
					<ToggleGroup.Item value="left">Left</ToggleGroup.Item>
					<ToggleGroup.Item value="center">Center</ToggleGroup.Item>
					<ToggleGroup.Item value="right">Right</ToggleGroup.Item>
				</ToggleGroup.Root>
			</div>
		{/snippet}
