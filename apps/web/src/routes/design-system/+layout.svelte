<script lang="ts">
	import { Moon01Icon, Sun01Icon } from "@hugeicons/core-free-icons";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { ModeWatcher, mode, toggleMode } from "mode-watcher";
	import type { Snippet } from "svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import * as Sidebar from "#lib/components/ui/sidebar/index.js";

	import "../../app.css";

	let { children }: { children: Snippet } = $props();

	const navLinks: Array<[string, string]> = [
		["foundations", "Foundations"],
		["actions", "Actions"],
		["forms", "Forms"],
		["navigation", "Navigation"],
		["overlays", "Overlays"],
		["feedback", "Feedback"],
		["data", "Data"],
		["layout", "Layout"],
		["chat", "Chat and utility"],
	];
</script>

<ModeWatcher />
<Sidebar.Provider>
	<Sidebar.Root>
		<Sidebar.Header>
			<div class="px-2 py-1">
				<p class="text-sm font-semibold">Catalyst</p>
				<p class="text-xs text-muted-foreground">Design system</p>
			</div>
		</Sidebar.Header>
		<Sidebar.Content>
			<Sidebar.Group>
				<Sidebar.GroupLabel>Catalog</Sidebar.GroupLabel>
				<Sidebar.GroupContent>
					<Sidebar.Menu>
						{#each navLinks as [id, label] (id)}
							<Sidebar.MenuItem>
								<Sidebar.MenuButton>
									{#snippet child({ props })}
										<a href="#{id}" {...props}>{label}</a>
									{/snippet}
								</Sidebar.MenuButton>
							</Sidebar.MenuItem>
						{/each}
					</Sidebar.Menu>
				</Sidebar.GroupContent>
			</Sidebar.Group>
		</Sidebar.Content>
		<Sidebar.Footer>
			<p class="px-2 font-mono text-[11px] text-muted-foreground">preset b1FQgLzTM</p>
		</Sidebar.Footer>
		<Sidebar.Rail />
	</Sidebar.Root>

	<Sidebar.Inset>
		<header
			class="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur"
		>
			<Sidebar.Trigger class="-ml-1" />
			<Separator orientation="vertical" class="mr-2 h-4" />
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
	}
</style>
