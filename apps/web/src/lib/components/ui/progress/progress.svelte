<script lang="ts">
	import { Progress as ProgressPrimitive } from "bits-ui";
	import { cn } from "#lib/utils.js";
	import type { HTMLAttributes } from "svelte/elements";

	type ProgressOwnProps = Omit<
		ProgressPrimitive.RootProps,
		keyof HTMLAttributes<HTMLDivElement> | "child" | "children" | "style" | "ref" | "id"
	>;
	type ProgressProps = ProgressOwnProps &
		Omit<HTMLAttributes<HTMLDivElement>, keyof ProgressOwnProps | "style" | "id"> &
		Pick<ProgressPrimitive.RootProps, "style" | "id" | "ref">;

	let {
		ref = $bindable(null),
		class: className,
		max = 100,
		value,
		...restProps
	}: ProgressProps = $props();
</script>

<ProgressPrimitive.Root
	bind:ref
	data-slot="progress"
	class={cn("bg-muted h-1 rounded-full relative flex w-full items-center overflow-x-hidden", className)}
	{...(value !== undefined ? { value } : {})}
	{max}
	{...restProps}
>
	<div
		data-slot="progress-indicator"
		class="bg-primary size-full flex-1 transition-all"
		style="transform: translateX(-{100 - (100 * (value ?? 0)) / (max ?? 1)}%)"
	></div>
</ProgressPrimitive.Root>
