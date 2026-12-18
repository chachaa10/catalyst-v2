<script lang="ts">
	import { Select as SelectPrimitive } from "bits-ui";
	import { HugeiconsIcon } from "@hugeicons/svelte"
	import Tick02Icon from '@hugeicons/core-free-icons/Tick02Icon';
	import { cn } from "#lib/utils.js";
	import type { Snippet } from "svelte";
	import type { HTMLAttributes } from "svelte/elements";

	type SelectItemOwnProps = {
		value: string;
		label?: string;
		disabled?: boolean;
		onHighlight?: () => void;
		onUnhighlight?: () => void;
		children?: Snippet<[{ selected: boolean; highlighted: boolean }]>;
	};
	type SelectItemProps = SelectItemOwnProps &
		Omit<HTMLAttributes<HTMLDivElement>, keyof SelectItemOwnProps | "style" | "id"> &
		Pick<SelectPrimitive.ItemProps, "style" | "id" | "ref">;

	let {
		ref = $bindable(null),
		class: className,
		value,
		label,
		children: childrenProp,
		...restProps
	}: SelectItemProps = $props();
</script>

<SelectPrimitive.Item
	bind:ref
	{value}
	{...(label !== undefined ? { label } : {})}
	data-slot="select-item"
	class={cn(
		"focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground gap-1.5 rounded-md py-1 pr-8 pl-1.5 text-sm [&_svg:not([class*='size-'])]:size-4 *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2 relative flex w-full cursor-default items-center outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
		"data-highlighted:bg-accent data-highlighted:text-accent-foreground",
		className
	)}
	{...restProps}
>
	{#snippet children({ selected, highlighted })}
		<span class="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
			{#if selected}
				<HugeiconsIcon icon={Tick02Icon} strokeWidth={2} class="pointer-events-none" />
			{/if}
		</span>
		<span class="flex flex-1 gap-2 shrink-0 whitespace-nowrap">
			{#if childrenProp}
				{@render childrenProp({ selected, highlighted })}
			{:else}
				{label || value}
			{/if}
		</span>
	{/snippet}
</SelectPrimitive.Item>
