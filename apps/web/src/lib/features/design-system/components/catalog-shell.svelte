<script lang="ts">
	import Chat01Icon from "@hugeicons/core-free-icons/Chat01Icon";
	import Compass01Icon from "@hugeicons/core-free-icons/Compass01Icon";
	import DatabaseIcon from "@hugeicons/core-free-icons/DatabaseIcon";
	import FormIcon from "@hugeicons/core-free-icons/FormIcon";
	import LayoutDashboardIcon from "@hugeicons/core-free-icons/LayoutDashboardIcon";
	import LayoutTemplateIcon from "@hugeicons/core-free-icons/LayoutTemplateIcon";
	import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
	import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
	import Moon01Icon from "@hugeicons/core-free-icons/Moon01Icon";
	import MousePointer01Icon from "@hugeicons/core-free-icons/MousePointer01Icon";
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import SwatchIcon from "@hugeicons/core-free-icons/SwatchIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { ModeWatcher, mode, toggleMode } from "mode-watcher";
	import type { Snippet } from "svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import * as Sidebar from "#lib/components/ui/sidebar/index.js";

	import SidebarToggle from "./sidebar-toggle.svelte";


	let { children }: { children: Snippet } = $props();

	type NavIcon = typeof SwatchIcon;

	const navLinks: [string, string, NavIcon][] = [
		["foundations", "Foundations", SwatchIcon],
		["actions", "Actions", MousePointer01Icon],
		["forms", "Forms", FormIcon],
		["navigation", "Navigation", Compass01Icon],
		["overlays", "Overlays", Layers01Icon],
		["feedback", "Feedback", Message01Icon],
		["data", "Data", DatabaseIcon],
		["layout", "Layout", LayoutDashboardIcon],
		["patterns", "Patterns", LayoutTemplateIcon],
		["chat", "Chat and utility", Chat01Icon],
	];
</script>

<ModeWatcher />
<Sidebar.Provider>
	<Sidebar.Root collapsible="icon">
		<Sidebar.Header>
			<div class="sidebar-head-row flex items-center gap-2 px-2 py-1">
				<img
					src="/catalyst-logo.png"
					alt="Catalyst"
					class="brand-logo size-9 shrink-0 object-contain"
				/>
				<div class="sidebar-brand-text min-w-0 flex-1">
					<p class="truncate text-sm font-semibold">Catalyst</p>
					<p class="truncate text-xs text-muted-foreground">Design system</p>
				</div>
				<SidebarToggle />
			</div>
		</Sidebar.Header>
		<Sidebar.Content>
			<Sidebar.Group>
				<Sidebar.GroupLabel>Catalog</Sidebar.GroupLabel>
				<Sidebar.GroupContent>
					<Sidebar.Menu>
						{#each navLinks as [id, label, icon] (id)}
							<Sidebar.MenuItem>
								<Sidebar.MenuButton tooltipContent={label}>
									{#snippet child({ props })}
										<a href="#{id}" {...props}><HugeiconsIcon icon={icon} /><span>{label}</span></a>
									{/snippet}
								</Sidebar.MenuButton>
							</Sidebar.MenuItem>
						{/each}
					</Sidebar.Menu>
				</Sidebar.GroupContent>
			</Sidebar.Group>
		</Sidebar.Content>
		<Sidebar.Footer>
			<p class="sidebar-foot-text px-2 font-mono text-[11px] text-muted-foreground">preset b1FQgLzTM</p>
		</Sidebar.Footer>
		<Sidebar.Rail />
	</Sidebar.Root>

	<Sidebar.Inset>
		<header
			class="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur"
		>
			<Sidebar.Trigger class="-ml-1 md:hidden" />
			<Separator orientation="vertical" class="mr-2 h-4 md:hidden" />
			<h1 class="text-base font-semibold tracking-tight">Design system</h1>
			<p class="hidden font-mono text-xs text-muted-foreground md:block">
				shadcn-svelte · nova · neutral · hugeicons
			</p>
			<div class="ml-auto">
				<Button variant="outline" size="icon" onclick={toggleMode} aria-label="Toggle theme">
					{#if mode.current === "dark"}
						<HugeiconsIcon icon={Sun01Icon} />
					{:else}
						<HugeiconsIcon icon={Moon01Icon} />
					{/if}
				</Button>
			</div>
		</header>
		<div class="flex-1">
			{@render children()}
		</div>
	</Sidebar.Inset>
</Sidebar.Provider>
