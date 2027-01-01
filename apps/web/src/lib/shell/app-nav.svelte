<script lang="ts">
	import { resolve } from "$app/paths";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { toAppPath } from "#lib/navigation/app-path.js";
	import * as Tooltip from "#lib/components/ui/tooltip/index.js";

	import type { AppNavGroup } from "./types.ts";

	interface Props {
		ariaLabel: string;
		collapsed: boolean;
		groups: readonly AppNavGroup[];
		onNavigate?: (() => void) | undefined;
	}

	let { ariaLabel, collapsed, groups, onNavigate }: Props = $props();
</script>

<nav aria-label={ariaLabel} class="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-4">
	{#each groups as group, groupIndex (group.id)}
		<div
			class={collapsed
				? groupIndex === 0
					? ""
					: "mt-3 border-t border-border/70 pt-3"
				: groupIndex === 0
					? ""
					: "mt-3"}
		>
			{#if !collapsed && group.label}
				<p
					class="px-3 pb-1.5 text-[11px] leading-4 font-semibold tracking-[0.08em] text-muted-foreground uppercase"
				>
					{group.label}
				</p>
			{/if}
			<ul class="flex flex-col gap-0.5">
				{#each group.items as item (item.id)}
					<li>
						<Tooltip.Root>
							<Tooltip.Trigger>
								{#snippet child({ props })}
									<a
										{...props}
										href={resolve(toAppPath(item.href))}
										aria-current={item.active ? "page" : undefined}
										onclick={onNavigate}
										class="relative flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm no-underline outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 {item.active
											? 'bg-primary/5 font-semibold text-foreground'
											: 'text-muted-foreground hover:bg-muted hover:text-foreground'} {collapsed
											? 'justify-center px-0'
											: ''}"
									>
										<span
											aria-hidden="true"
											class="absolute inset-y-1.5 start-0 w-[3px] rounded-full {item.active
												? 'bg-primary'
												: 'bg-transparent'}"
										></span>
										<HugeiconsIcon
											icon={item.icon}
											class="size-4 shrink-0 {item.active
												? 'text-primary'
												: 'text-muted-foreground'}"
											aria-hidden="true"
										/>
										<span class={collapsed ? "sr-only" : "truncate"}>{item.label}</span>
									</a>
								{/snippet}
							</Tooltip.Trigger>
							{#if collapsed}
								<Tooltip.Portal>
									<Tooltip.Content side="right" align="center">{item.label}</Tooltip.Content>
								</Tooltip.Portal>
							{/if}
						</Tooltip.Root>
					</li>
				{/each}
			</ul>
		</div>
	{/each}
</nav>