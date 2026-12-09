<script lang="ts">
	import { cn } from '#lib/utils.js';
import type { WithElementRef } from '#lib/utils.js';
	import type { HTMLTableAttributes } from "svelte/elements";

	import { setTableResize } from "./resize-context.js";

	let {
		ref = $bindable(null),
		containerRef = $bindable(null),
		class: className,
		containerClass,
		children,
		...restProps
	}: WithElementRef<HTMLTableAttributes> & {
		containerClass?: string;
		containerRef?: HTMLDivElement | null;
	} = $props();

	const widths = $state<Record<number, number>>({});
	let columnCount = 0;

	setTableResize({
		nextColumn: () => {
			const index = columnCount;
			columnCount += 1;

			return index;
		},
		setWidth: (index, width) => {
			widths[index] = width;
		},
		widthOf: (index) => widths[index],
	});
</script>

<div
		bind:this={containerRef}
		data-slot="table-container"
		class={cn("relative w-full overflow-x-auto", containerClass)}
	>
	<table bind:this={ref} data-slot="table" class={cn("w-full caption-bottom text-sm", className)} {...restProps}>
		{@render children?.()}
	</table>
</div>
