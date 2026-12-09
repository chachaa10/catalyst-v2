<script lang="ts">
	import { cn } from '#lib/utils.js';
import type { WithElementRef } from '#lib/utils.js';
	import type { HTMLThAttributes } from "svelte/elements";

	import { getTableResize } from "./resize-context.js";

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLThAttributes> = $props();

	const resize = getTableResize();
	const column = resize?.nextColumn() ?? -1;
	const width = $derived(column >= 0 ? resize?.widthOf(column) : undefined);
	let resizeStart: { x: number; width: number } | null = null;

	const clampWidth = (value: number) =>
		Math.round(Math.min(640, Math.max(48, value)));

	const currentWidth = () =>
		width ?? ref?.getBoundingClientRect().width ?? 96;

	const startResize = (event: PointerEvent) => {
		event.preventDefault();
		event.stopPropagation();

		resizeStart = { x: event.clientX, width: currentWidth() };

		const { target } = event;

		if (target instanceof HTMLElement) {
			target.setPointerCapture(event.pointerId);
		}
	};

	const moveResize = (event: PointerEvent) => {
		if (resizeStart === null || resize === undefined || column < 0) {
			return;
		}

		resize.setWidth(
			column,
			clampWidth(resizeStart.width + event.clientX - resizeStart.x)
		);
	};

	const endResize = (event: PointerEvent) => {
		if (resizeStart === null) {
			return;
		}

		resizeStart = null;

		const { target } = event;

		if (target instanceof HTMLElement && target.hasPointerCapture(event.pointerId)) {
			target.releasePointerCapture(event.pointerId);
		}
	};

	const resizeWithKey = (event: KeyboardEvent) => {
		if (resize === undefined || column < 0) {
			return;
		}

		const step = event.shiftKey ? 48 : 16;

		if (event.key === "ArrowLeft") {
			event.preventDefault();
			resize.setWidth(column, clampWidth(currentWidth() - step));

			return;
		}

		if (event.key === "ArrowRight") {
			event.preventDefault();
			resize.setWidth(column, clampWidth(currentWidth() + step));

			return;
		}

		if (event.key === "Home") {
			event.preventDefault();
			resize.setWidth(column, 48);

			return;
		}

		if (event.key === "End") {
			event.preventDefault();
			resize.setWidth(column, 640);
		}
	};
</script>

<th
	bind:this={ref}
	data-slot="table-head"
	class={cn("text-table-head-ink relative h-10 px-2 text-left align-middle font-semibold whitespace-nowrap [&:has([role=checkbox])]:pr-0", className)}
	style={width === undefined ? undefined : `width: ${width}px; min-width: ${width}px`}
	{...restProps}
>
	{@render children?.()}
	{#if resize && column >= 0}
		<button
			aria-label="Resize column"
			class="absolute inset-y-0 end-0 z-10 w-2 cursor-col-resize touch-none bg-transparent hover:bg-primary/40 focus-visible:bg-primary/60"
			onkeydown={resizeWithKey}
			onpointerdown={startResize}
			onpointermove={moveResize}
			onpointerup={endResize}
			onpointercancel={endResize}
			type="button"
		></button>
	{/if}
</th>
