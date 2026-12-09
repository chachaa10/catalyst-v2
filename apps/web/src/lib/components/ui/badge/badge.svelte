<script lang="ts" module>
	export { badgeVariants, type BadgeVariant } from "./variants.js";
</script>

<script lang="ts">
	import { cn } from '#lib/utils.js';
import type { WithElementRef } from '#lib/utils.js';
	import { badgeVariants } from './variants.js';
import type { BadgeVariant } from './variants.js';
	import type { HTMLAnchorAttributes } from "svelte/elements";

	let {
		ref = $bindable(null),
		href,
		class: className,
		variant = "default",
		children,
		...restProps
	}: WithElementRef<HTMLAnchorAttributes> & {
		variant?: BadgeVariant;
	} = $props();
</script>

<svelte:element
	this={href ? "a" : "span"}
	bind:this={ref}
	data-slot="badge"
	{href}
	class={cn(badgeVariants({ variant }), className)}
	{...restProps}
>
	{@render children?.()}
</svelte:element>
