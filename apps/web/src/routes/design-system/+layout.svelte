<script lang="ts">
	import {
		Chat01Icon,
		Compass01Icon,
		DatabaseIcon,
		FormIcon,
		LayoutDashboardIcon,
		LayoutTemplateIcon,
		Layers01Icon,
		Message01Icon,
		Moon01Icon,
		MousePointer01Icon,
		Sun01Icon,
		SwatchIcon,
	} from "@hugeicons/core-free-icons";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { ModeWatcher, mode, toggleMode } from "mode-watcher";
	import type { Snippet } from "svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import * as Sidebar from "#lib/components/ui/sidebar/index.js";

	import SidebarToggle from "./sidebar-toggle.svelte";

	import "../../app.css";

	let { children }: { children: Snippet } = $props();

	type NavIcon = typeof SwatchIcon;

	const navLinks: Array<[string, string, NavIcon]> = [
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

<style>
	@media (prefers-reduced-motion: no-preference) {
		:global(html) {
			scroll-behavior: smooth;
		}
		/* Sidebar open/close: eased width, icon/label crossfade */
		:global([data-slot="sidebar-gap"]),
		:global([data-slot="sidebar-container"]) {
			transition-duration: 350ms;
			transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
		}
		:global([data-sidebar="menu-button"]) {
			transition:
				width 350ms cubic-bezier(0.22, 1, 0.36, 1),
				height 250ms ease,
				padding 250ms ease,
				background-color 200ms ease,
				color 200ms ease;
		}
		:global([data-sidebar="menu-button"] svg) {
			transition:
				transform 300ms cubic-bezier(0.22, 1, 0.36, 1),
				opacity 200ms ease;
		}
		:global([data-sidebar="menu-button"] > span:last-child) {
			transition:
				opacity 200ms ease 80ms,
				transform 300ms cubic-bezier(0.22, 1, 0.36, 1) 80ms;
		}
		:global([data-state="collapsed"] [data-sidebar="menu-button"] > span:last-child) {
			opacity: 0;
			transform: translateX(-6px);
			transition-delay: 0ms;
		}
		:global([data-state="collapsed"] [data-sidebar="menu-button"] svg) {
			transform: scale(0.92);
		}
		.sidebar-brand-text,
		.brand-logo,
		.sidebar-foot-text {
			transition:
				opacity 180ms ease 60ms,
				transform 300ms cubic-bezier(0.22, 1, 0.36, 1) 60ms;
		}
		:global([data-state="collapsed"]) .sidebar-brand-text,
		:global([data-state="collapsed"]) .sidebar-foot-text {
			opacity: 0;
			transform: translateX(-6px);
			transition-delay: 0ms;
		}
		:global([data-state="collapsed"]) .sidebar-brand-text,
		:global([data-state="collapsed"]) .brand-logo {
			position: absolute;
			visibility: hidden;
		}
		:global([data-state="collapsed"]) .sidebar-head-row {
			flex-direction: column;
		}
		/* Brand toggle hover swap — global because .sidebar-toggle is the Button root */
		:global(.sidebar-toggle:hover .toggle-chevron),
		:global(.sidebar-toggle:focus-visible .toggle-chevron) {
			opacity: 1;
		}
		:global([data-state="collapsed"] .sidebar-toggle:hover .toggle-logo),
		:global([data-state="collapsed"] .sidebar-toggle:focus-visible .toggle-logo) {
			opacity: 0;
			transform: scale(0.7);
		}
		:global([data-state="collapsed"] .sidebar-toggle:hover .toggle-chevron),
		:global([data-state="collapsed"] .sidebar-toggle:focus-visible .toggle-chevron) {
			opacity: 1;
		}
	}
</style>
