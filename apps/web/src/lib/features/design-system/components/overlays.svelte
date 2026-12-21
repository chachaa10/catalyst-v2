<script lang="ts">
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import * as Drawer from "#lib/components/ui/drawer/index.js";
	import * as HoverCard from "#lib/components/ui/hover-card/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import * as Popover from "#lib/components/ui/popover/index.js";
	import * as Sheet from "#lib/components/ui/sheet/index.js";
	import * as Tooltip from "#lib/components/ui/tooltip/index.js";
	import type { DemoSnippet, HeadSnippet } from "@/lib/features/design-system/model.svelte.js";

	let { demo, head }: { demo: DemoSnippet; head: HeadSnippet } = $props();
</script>

		<section>
			{@render head("overlays", "Overlays", "Dialogs, sheets, drawers, popovers, and tooltips. All interactive — open each one.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("dialog / alert-dialog", RenderDialogs)}
				{@render demo("sheet / drawer", RenderSheetDrawer)}
				{@render demo("popover / hover-card / tooltip", RenderPopovers)}
			</div>
		</section>

		{#snippet RenderDialogs()}
			<div class="flex flex-wrap gap-2">
				<Dialog.Root>
					<Dialog.Trigger>
						{#snippet child({ props })}
							<Button variant="outline" {...props}>Edit profile</Button>
						{/snippet}
					</Dialog.Trigger>
					<Dialog.Portal>
						<Dialog.Overlay />
						<Dialog.Content>
							<Dialog.Header>
								<Dialog.Title>Edit profile</Dialog.Title>
								<Dialog.Description>
									Make changes to your profile here. Click save when you are done.
								</Dialog.Description>
							</Dialog.Header>
							<div class="grid gap-3 py-2">
								<div class="grid gap-1.5">
									<Label for="ds-dialog-name">Name</Label>
									<Input id="ds-dialog-name" value="Pedro Santos" />
								</div>
							</div>
							<Dialog.Footer>
								<Dialog.Close>
									{#snippet child({ props })}<Button variant="outline" {...props}>Cancel</Button>{/snippet}
								</Dialog.Close>
								<Dialog.Close>
									{#snippet child({ props })}<Button {...props}>Save changes</Button>{/snippet}
								</Dialog.Close>
							</Dialog.Footer>
						</Dialog.Content>
					</Dialog.Portal>
				</Dialog.Root>

				<AlertDialog.Root>
					<AlertDialog.Trigger>
						{#snippet child({ props })}
							<Button variant="destructive" {...props}>Delete account</Button>
						{/snippet}
					</AlertDialog.Trigger>
					<AlertDialog.Portal>
						<AlertDialog.Overlay />
						<AlertDialog.Content>
							<AlertDialog.Header>
								<AlertDialog.Title>Are you absolutely sure?</AlertDialog.Title>
								<AlertDialog.Description>
									This action cannot be undone. This will permanently delete your account.
								</AlertDialog.Description>
							</AlertDialog.Header>
							<AlertDialog.Footer>
								<AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
								<AlertDialog.Action variant="destructive">Continue</AlertDialog.Action>
							</AlertDialog.Footer>
						</AlertDialog.Content>
					</AlertDialog.Portal>
				</AlertDialog.Root>
			</div>
		{/snippet}

		{#snippet RenderSheetDrawer()}
			<div class="flex flex-wrap gap-2">
				<Sheet.Root>
					<Sheet.Trigger>
						{#snippet child({ props })}
							<Button variant="outline" {...props}>Open sheet</Button>
						{/snippet}
					</Sheet.Trigger>
					<Sheet.Portal>
						<Sheet.Overlay />
						<Sheet.Content>
							<Sheet.Header>
								<Sheet.Title>Edit profile</Sheet.Title>
								<Sheet.Description>Side panel for filters or settings.</Sheet.Description>
							</Sheet.Header>
							<Sheet.Footer>
								<Sheet.Close>
									{#snippet child({ props })}<Button {...props}>Save</Button>{/snippet}
								</Sheet.Close>
							</Sheet.Footer>
						</Sheet.Content>
					</Sheet.Portal>
				</Sheet.Root>

				<Drawer.Root>
					<Drawer.Trigger>
						{#snippet child({ props })}
							<Button variant="outline" {...props}>Open drawer</Button>
						{/snippet}
					</Drawer.Trigger>
					<Drawer.Portal>
						<Drawer.Overlay />
						<Drawer.Content>
							<Drawer.Header>
								<Drawer.Title>Move Goal</Drawer.Title>
								<Drawer.Description>Set your daily activity goal.</Drawer.Description>
							</Drawer.Header>
							<Drawer.Footer>
								<Button>Submit</Button>
								<Drawer.Close>
									{#snippet child({ props })}<Button variant="outline" {...props}>Cancel</Button>{/snippet}
								</Drawer.Close>
							</Drawer.Footer>
						</Drawer.Content>
					</Drawer.Portal>
				</Drawer.Root>
			</div>
		{/snippet}

		{#snippet RenderPopovers()}
			<Tooltip.Provider>
				<div class="flex flex-wrap items-start gap-2">
					<Popover.Root>
						<Popover.Trigger>
							{#snippet child({ props })}
								<Button variant="outline" {...props}>Popover</Button>
							{/snippet}
						</Popover.Trigger>
						<Popover.Portal>
							<Popover.Content class="w-64">
								<Popover.Header>
									<Popover.Title>Dimensions</Popover.Title>
									<Popover.Description>Set the dimensions for the layer.</Popover.Description>
								</Popover.Header>
								<Popover.Close>
									{#snippet child({ props })}<Button size="sm" class="mt-3" {...props}>Close</Button>{/snippet}
								</Popover.Close>
							</Popover.Content>
						</Popover.Portal>
					</Popover.Root>

					<HoverCard.Root>
						<HoverCard.Trigger>
							{#snippet child({ props })}
								<Button variant="link" {...props}>@shadcn-svelte</Button>
							{/snippet}
						</HoverCard.Trigger>
						<HoverCard.Portal>
							<HoverCard.Content>
								<p class="text-sm font-semibold">@shadcn-svelte</p>
								<p class="text-sm text-muted-foreground">Beautifully designed components built with Bits UI.</p>
							</HoverCard.Content>
						</HoverCard.Portal>
					</HoverCard.Root>

					<Tooltip.Root>
						<Tooltip.Trigger>
							{#snippet child({ props })}
								<Button variant="outline" {...props}>Hover me</Button>
							{/snippet}
						</Tooltip.Trigger>
						<Tooltip.Portal>
							<Tooltip.Content>Add to favorites</Tooltip.Content>
						</Tooltip.Portal>
					</Tooltip.Root>
				</div>
			</Tooltip.Provider>
		{/snippet}
