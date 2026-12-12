<script lang="ts">
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import * as Accordion from "#lib/components/ui/accordion/index.js";
	import * as AspectRatio from "#lib/components/ui/aspect-ratio/index.js";
	import * as Avatar from "#lib/components/ui/avatar/index.js";
	import * as Badge from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Collapsible from "#lib/components/ui/collapsible/index.js";
	import * as Item from "#lib/components/ui/item/index.js";
	import * as Kbd from "#lib/components/ui/kbd/index.js";
	import * as Marker from "#lib/components/ui/marker/index.js";
	import * as Resizable from "#lib/components/ui/resizable/index.js";
	import * as ScrollArea from "#lib/components/ui/scroll-area/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import type { DesignSystemCatalogModel, DemoSnippet, HeadSnippet } from "@/lib/features/design-system/model.svelte.js";

	let { demo, head, model = $bindable() }: { demo: DemoSnippet; head: HeadSnippet; model: DesignSystemCatalogModel } = $props();
</script>

		<section>
			{@render head("layout", "Layout", "Cards, accordions, collapsibles, scroll areas, resizable panes, avatars, items, and keyboard hints.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("card / avatar", RenderCardAvatar)}
				{@render demo("accordion / collapsible", RenderAccordion)}
				{@render demo("aspect-ratio / scroll-area / separator", RenderLayoutBits)}
				{@render demo("resizable", RenderResizable)}
				{@render demo("item / kbd / marker", RenderItemBits)}
			</div>
		</section>

		{#snippet RenderCardAvatar()}
			<div class="grid gap-4">
				<Card.Root class="w-full">
					<Card.Header>
						<Card.Title>Card title</Card.Title>
						<Card.Description>Card description goes here.</Card.Description>
						<Card.Action><Badge.Badge>New</Badge.Badge></Card.Action>
					</Card.Header>
					<Card.Content>
						<p class="text-sm text-muted-foreground">Card content with a short summary.</p>
					</Card.Content>
					<Card.Footer>
						<Button size="sm">Action</Button>
					</Card.Footer>
				</Card.Root>
				<Avatar.Group>
					<Avatar.Root>
						<Avatar.Image src="https://github.com/shadcn.png" alt="@shadcn" />
						<Avatar.Fallback>CN</Avatar.Fallback>
					</Avatar.Root>
					<Avatar.Root>
						<Avatar.Fallback>JD</Avatar.Fallback>
						<Avatar.Badge />
					</Avatar.Root>
					<Avatar.Root>
						<Avatar.Fallback>MR</Avatar.Fallback>
					</Avatar.Root>
					<Avatar.GroupCount>+9</Avatar.GroupCount>
				</Avatar.Group>
			</div>
		{/snippet}

		{#snippet RenderAccordion()}
			<div class="grid gap-5">
				<Accordion.Root type="single" bind:value={model.accordionValue}>
					<Accordion.Item value="one">
						<Accordion.Trigger>Is it accessible?</Accordion.Trigger>
						<Accordion.Content>Yes. It adheres to the WAI-ARIA design pattern.</Accordion.Content>
					</Accordion.Item>
					<Accordion.Item value="two">
						<Accordion.Trigger>How do I style it?</Accordion.Trigger>
						<Accordion.Content>Use Tailwind classes and CSS variables.</Accordion.Content>
					</Accordion.Item>
				</Accordion.Root>
				<Collapsible.Root bind:open={model.collapsibleOpen}>
					<div class="flex items-center justify-between">
						<p class="text-sm font-medium">@peduarte starred 3 repositories</p>
						<Collapsible.Trigger>
							{#snippet child({ props })}
								<Button variant="ghost" size="sm" {...props}>{model.collapsibleOpen ? "Less" : "More"}</Button>
							{/snippet}
						</Collapsible.Trigger>
					</div>
					<Collapsible.Content>
						<div class="grid gap-1 pt-2">
							<p class="rounded-md border px-3 py-2 font-mono text-xs">@radix-ui/primitives</p>
							<p class="rounded-md border px-3 py-2 font-mono text-xs">@radix-ui/colors</p>
						</div>
					</Collapsible.Content>
				</Collapsible.Root>
			</div>
		{/snippet}

		{#snippet RenderLayoutBits()}
			<div class="grid gap-4">
				<AspectRatio.Root ratio={16 / 9} class="overflow-hidden rounded-lg">
					<div class="flex h-full items-center justify-center bg-secondary text-sm text-muted-foreground">
						16 / 9
					</div>
				</AspectRatio.Root>
				<Separator />
				<ScrollArea.Root class="h-32 rounded-md border">
					<div class="p-3">
						{#each Array.from({ length: 12 }, (_, i) => `Item ${i + 1}`) as label (label)}
							<p class="py-1 text-sm">{label}</p>
						{/each}
					</div>
				</ScrollArea.Root>
			</div>
		{/snippet}

		{#snippet RenderResizable()}
			<Resizable.PaneGroup direction="horizontal" class="min-h-40 rounded-lg border">
				<Resizable.Pane defaultSize={60}>
					<div class="flex h-full items-center justify-center p-4 text-sm">Left panel</div>
				</Resizable.Pane>
				<Resizable.Handle />
				<Resizable.Pane defaultSize={40}>
					<div class="flex h-full items-center justify-center p-4 text-sm">Right panel</div>
				</Resizable.Pane>
			</Resizable.PaneGroup>
		{/snippet}

		{#snippet RenderItemBits()}
			<div class="grid gap-4">
				<Item.Root variant="outline">
					<Item.Media variant="icon"><HugeiconsIcon icon={Sun01Icon} /></Item.Media>
					<Item.Content>
						<Item.Title>Basic item</Item.Title>
						<Item.Description>A simple list item with an icon.</Item.Description>
					</Item.Content>
					<Item.Actions>
						<Button size="sm">Open</Button>
					</Item.Actions>
				</Item.Root>
				<div class="flex flex-wrap items-center gap-3">
					<span class="flex items-center gap-1 text-sm text-muted-foreground">
						<Kbd.Root>⌘</Kbd.Root><Kbd.Root>K</Kbd.Root> to search
					</span>
				</div>
				<Marker.Root>
					<Marker.Icon><HugeiconsIcon icon={Sun01Icon} /></Marker.Icon>
					<Marker.Content>Deployment finished</Marker.Content>
				</Marker.Root>
			</div>
		{/snippet}
