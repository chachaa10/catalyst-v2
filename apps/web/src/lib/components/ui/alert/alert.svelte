<script lang="ts">
	import { alertVariants } from './variants.js';
import type { AlertVariant } from './variants.js';

	import { cn } from '#lib/utils.js';
import type { WithElementRef } from '#lib/utils.js';
	import type { HTMLAttributes } from "svelte/elements";

	let {
		ref = $bindable(null),
		class: className,
		variant = "default",
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> & {
		variant?: AlertVariant;
	} = $props();
</script>

<div
	bind:this={ref}
	data-slot="alert"
	role="alert"
	class={cn(alertVariants({ variant }), className)}
	{...restProps}
>
	{@render children?.()}
</div>
