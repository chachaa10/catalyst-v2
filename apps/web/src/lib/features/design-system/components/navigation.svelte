<script lang="ts">
	import Moon01Icon from "@hugeicons/core-free-icons/Moon01Icon";
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import * as Breadcrumb from "#lib/components/ui/breadcrumb/index.js";
	import { Button, buttonVariants } from "#lib/components/ui/button/index.js";
	import * as Command from "#lib/components/ui/command/index.js";
	import * as ContextMenu from "#lib/components/ui/context-menu/index.js";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.js";
	import * as Menubar from "#lib/components/ui/menubar/index.js";
	import * as NavigationMenu from "#lib/components/ui/navigation-menu/index.js";
	import * as Pagination from "#lib/components/ui/pagination/index.js";
	import * as Sidebar from "#lib/components/ui/sidebar/index.js";
	import * as Tabs from "#lib/components/ui/tabs/index.js";
	import type { DesignSystemCatalogModel, DemoSnippet, HeadSnippet } from "@/lib/features/design-system/model.svelte.js";

	let { demo, head, model = $bindable() }: { demo: DemoSnippet; head: HeadSnippet; model: DesignSystemCatalogModel } = $props();
</script>

		<section>
			{@render head("navigation", "Navigation", "Tabs, menus, breadcrumbs, pagination, command palette, and the sidebar shell.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("tabs", RenderTabs)}
				{@render demo("breadcrumb", RenderBreadcrumb)}
				{@render demo("dropdown-menu / context-menu", RenderMenus)}
				{@render demo("menubar", RenderMenubar)}
				{@render demo("navigation-menu", RenderNavMenu)}
				{@render demo("pagination", RenderPagination)}
				{@render demo("command", RenderCommand)}
			</div>

			<div class="mt-4">
				{@render demo("sidebar", RenderSidebar)}
			</div>
		</section>

		{#snippet RenderTabs()}
			<Tabs.Root bind:value={model.tabsValue}>
				<Tabs.List>
					<Tabs.Trigger value="account">Account</Tabs.Trigger>
					<Tabs.Trigger value="password">Password</Tabs.Trigger>
					<Tabs.Trigger value="billing">Billing</Tabs.Trigger>
				</Tabs.List>
				<Tabs.Content value="account">
					<p class="py-3 text-sm text-muted-foreground">Account settings panel.</p>
				</Tabs.Content>
				<Tabs.Content value="password">
					<p class="py-3 text-sm text-muted-foreground">Password change panel.</p>
				</Tabs.Content>
				<Tabs.Content value="billing">
					<p class="py-3 text-sm text-muted-foreground">Billing panel.</p>
				</Tabs.Content>
			</Tabs.Root>
		{/snippet}

		{#snippet RenderBreadcrumb()}
			<Breadcrumb.Root>
				<Breadcrumb.List>
					<Breadcrumb.Item>
						<Breadcrumb.Link href="#">Home</Breadcrumb.Link>
					</Breadcrumb.Item>
					<Breadcrumb.Separator />
					<Breadcrumb.Item>
						<Breadcrumb.Link href="#">Components</Breadcrumb.Link>
					</Breadcrumb.Item>
					<Breadcrumb.Separator />
					<Breadcrumb.Item>
						<Breadcrumb.Page>Breadcrumb</Breadcrumb.Page>
					</Breadcrumb.Item>
				</Breadcrumb.List>
			</Breadcrumb.Root>
		{/snippet}

		{#snippet RenderMenus()}
			<div class="flex flex-wrap items-start gap-4">
<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button variant="outline" {...props}>Open menu</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content>
						<DropdownMenu.Label>My Account</DropdownMenu.Label>
						<DropdownMenu.Separator />
						<DropdownMenu.Group>
							<DropdownMenu.Item>Profile</DropdownMenu.Item>
							<DropdownMenu.Item>Billing</DropdownMenu.Item>
							<DropdownMenu.Item>Settings</DropdownMenu.Item>
						</DropdownMenu.Group>
						<DropdownMenu.Separator />
						<DropdownMenu.CheckboxItem bind:checked={model.checkboxChecked}>
							Marketing emails
						</DropdownMenu.CheckboxItem>
					</DropdownMenu.Content>
				</DropdownMenu.Root>

				<ContextMenu.Root>
					<ContextMenu.Trigger
						class="flex h-28 w-44 items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground"
					>
						Right-click here
					</ContextMenu.Trigger>
					<ContextMenu.Portal>
						<ContextMenu.Content>
							<ContextMenu.Item>Copy</ContextMenu.Item>
							<ContextMenu.Item>Paste</ContextMenu.Item>
							<ContextMenu.Separator />
							<ContextMenu.Item>Reload</ContextMenu.Item>
						</ContextMenu.Content>
					</ContextMenu.Portal>
				</ContextMenu.Root>
			</div>
		{/snippet}

		{#snippet RenderMenubar()}
			<Menubar.Root>
				<Menubar.Menu>
					<Menubar.Trigger>File</Menubar.Trigger>
					<Menubar.Content>
						<Menubar.Item>New Tab</Menubar.Item>
						<Menubar.Item>New Window</Menubar.Item>
						<Menubar.Separator />
						<Menubar.Item>Share</Menubar.Item>
					</Menubar.Content>
				</Menubar.Menu>
				<Menubar.Menu>
					<Menubar.Trigger>Edit</Menubar.Trigger>
					<Menubar.Content>
						<Menubar.Item>Undo</Menubar.Item>
						<Menubar.Item>Redo</Menubar.Item>
						<Menubar.Separator />
						<Menubar.Item>Find</Menubar.Item>
					</Menubar.Content>
				</Menubar.Menu>
			</Menubar.Root>
		{/snippet}

		{#snippet RenderNavMenu()}
			<NavigationMenu.Root>
				<NavigationMenu.List>
					<NavigationMenu.Item>
						<NavigationMenu.Trigger>Getting started</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<ul class="grid w-64 gap-1 p-2">
								<li><NavigationMenu.Link href="#foundations" class="block rounded-md px-3 py-2 hover:bg-accent">Introduction</NavigationMenu.Link></li>
								<li><NavigationMenu.Link href="#actions" class="block rounded-md px-3 py-2 hover:bg-accent">Installation</NavigationMenu.Link></li>
								<li><NavigationMenu.Link href="#forms" class="block rounded-md px-3 py-2 hover:bg-accent">Typography</NavigationMenu.Link></li>
							</ul>
						</NavigationMenu.Content>
					</NavigationMenu.Item>
					<NavigationMenu.Item>
						<NavigationMenu.Link href="#data" class={buttonVariants({ variant: "ghost" })}>
							Components
						</NavigationMenu.Link>
					</NavigationMenu.Item>
				</NavigationMenu.List>
				<NavigationMenu.Viewport />
			</NavigationMenu.Root>
		{/snippet}

		{#snippet RenderPagination()}
			<Pagination.Root count={48} perPage={10} bind:page={model.pageState}>
				{#snippet children({ pages, range })}
					<div class="grid gap-2">
						<Pagination.Content>
							<Pagination.Item>
								<Pagination.Previous />
							</Pagination.Item>
							{#each pages as pageItem (pageItem.key)}
								<Pagination.Item>
									{#if pageItem.type === "page"}
										<Pagination.Link
											page={pageItem}
											isActive={pageItem.value === model.pageState}
										>
											{pageItem.value}
										</Pagination.Link>
									{:else}
										<Pagination.Ellipsis />
									{/if}
								</Pagination.Item>
							{/each}
							<Pagination.Item>
								<Pagination.Next />
							</Pagination.Item>
						</Pagination.Content>
						<p class="font-mono text-[11px] text-muted-foreground">
							range {range.start}–{range.end} of 48 · page {model.pageState}
						</p>
					</div>
				{/snippet}
			</Pagination.Root>
		{/snippet}

		{#snippet RenderCommand()}
			<div class="grid gap-3">
				<Command.Root class="rounded-lg border">
					<Command.Input placeholder="Type a command or search..." />
					<Command.List>
						<Command.Empty>No results found.</Command.Empty>
						<Command.Group heading="Suggestions">
							<Command.Item>Calendar</Command.Item>
							<Command.Item>Search Emoji</Command.Item>
							<Command.Item>Calculator</Command.Item>
						</Command.Group>
					</Command.List>
				</Command.Root>
				<div>
					<Button variant="outline" onclick={() => (model.commandOpen = true)}>
						Open command dialog
					</Button>
					<Command.Dialog bind:open={model.commandOpen}>
						<Command.Input placeholder="Type a command or search..." />
						<Command.List>
							<Command.Empty>No results found.</Command.Empty>
							<Command.Group heading="Suggestions">
								<Command.Item>Calendar</Command.Item>
								<Command.Item>Search Emoji</Command.Item>
							</Command.Group>
						</Command.List>
					</Command.Dialog>
				</div>
			</div>
		{/snippet}

		{#snippet RenderSidebar()}
			<div class="relative h-[400px] overflow-hidden rounded-lg border [&_[data-slot=sidebar-container]]:absolute [&_[data-slot=sidebar-container]]:h-full">
				<Sidebar.Provider class="h-full">
					<Sidebar.Root>
						<Sidebar.Header>
							<div class="px-2 py-1">
								<p class="text-sm font-semibold">Catalyst</p>
								<p class="text-xs text-muted-foreground">Design system shell</p>
							</div>
						</Sidebar.Header>
						<Sidebar.Content>
							<Sidebar.Group>
								<Sidebar.GroupLabel>Workspace</Sidebar.GroupLabel>
								<Sidebar.GroupContent>
									<Sidebar.Menu>
										<Sidebar.MenuItem>
											<Sidebar.MenuButton isActive>
												<HugeiconsIcon icon={Sun01Icon} />
												<span>Home</span>
											</Sidebar.MenuButton>
										</Sidebar.MenuItem>
										<Sidebar.MenuItem>
											<Sidebar.MenuButton>
												<HugeiconsIcon icon={Moon01Icon} />
												<span>Settings</span>
											</Sidebar.MenuButton>
										</Sidebar.MenuItem>
									</Sidebar.Menu>
								</Sidebar.GroupContent>
							</Sidebar.Group>
						</Sidebar.Content>
						<Sidebar.Footer>
							<p class="px-2 text-xs text-muted-foreground">Footer</p>
						</Sidebar.Footer>
						<Sidebar.Rail />
					</Sidebar.Root>
					<Sidebar.Inset class="p-4">
						<div class="flex items-center gap-2">
							<Sidebar.Trigger />
							<p class="text-sm font-medium">Inset content with a sidebar trigger.</p>
						</div>
					</Sidebar.Inset>
				</Sidebar.Provider>
			</div>
		{/snippet}
