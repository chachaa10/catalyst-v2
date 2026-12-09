<script lang="ts">
	import { Progress as ProgressPrimitive } from "bits-ui";
	import { cn } from '#lib/utils.js';
import type { WithoutChildrenOrChild } from '#lib/utils.js';

	type Defined<T> = {
		[K in keyof T]: Exclude<T[K], undefined>;
	};

	function defined<T extends object>(value: T): Defined<T>;
	function defined<T extends object>(value: T) {
		const result: Partial<T> = {};

		for (const key in value) {
			if (Object.hasOwn(value, key) && value[key] !== undefined) {
				result[key] = value[key];
			}
		}

		return result;
	}

	let {
		ref = $bindable(null),
		class: className,
		max = 100,
		value,
		...restProps
	}: WithoutChildrenOrChild<ProgressPrimitive.RootProps> = $props();

	const forwardedProps = $derived(defined({ value, max, ...restProps }));
</script>

<ProgressPrimitive.Root
	bind:ref
	data-slot="progress"
	class={cn("bg-muted h-1 rounded-full relative flex w-full items-center overflow-x-hidden", className)}
	{...forwardedProps}
>
	<div
		data-slot="progress-indicator"
		class="bg-primary size-full flex-1 transition-all"
		style="transform: translateX(-{100 - (100 * (value ?? 0)) / (max ?? 1)}%)"
	></div>
</ProgressPrimitive.Root>
