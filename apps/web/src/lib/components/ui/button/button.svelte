<script lang="ts" module>
	import { buttonVariants, type ButtonVariant, type ButtonSize, type ButtonProps } from "./button-variants.js";

	export { buttonVariants, type ButtonVariant, type ButtonSize, type ButtonProps };
</script>

<script lang="ts">
	import { resolve } from "$app/paths";
	import { mergeProps } from "bits-ui";

	import { toAppPath } from "#lib/navigation/app-path.js";
	import * as Tooltip from "#lib/components/ui/tooltip/index.js";
	import { cn } from "#lib/utils.js";

	let {
		class: className,
		variant = "default",
		size = "default",
		ref = $bindable(null),
		href = undefined,
		type = "button",
		disabled,
		tooltip = undefined,
		tooltipSide = "top",
		children,
		...restProps
	}: ButtonProps & {
		tooltip?: string | false | undefined;
		tooltipSide?: "top" | "right" | "bottom" | "left";
	} = $props();

	const ariaLabel = $derived(
		typeof restProps["aria-label"] === "string"
			? restProps["aria-label"]
			: undefined
	);
	const iconSize = $derived(
		size === "icon" ||
			size === "icon-sm" ||
			size === "icon-xs" ||
			size === "icon-lg"
	);
	const tooltipText = $derived(
		tooltip === false
			? undefined
			: (tooltip ?? (iconSize ? ariaLabel : undefined))
	);
</script>

{#snippet control(extraProps: Record<string, unknown>)}
	{@const merged = mergeProps(restProps, extraProps)}
	{#if typeof href === "string"}
		<a
			bind:this={ref}
			data-slot="button"
			class={cn(buttonVariants({ variant, size }), className)}
			href={disabled ? undefined : resolve(toAppPath(href))}
			aria-disabled={disabled}
			role={disabled ? "link" : undefined}
			tabindex={disabled ? -1 : undefined}
			{...merged}
		>
			{@render children?.()}
		</a>
	{:else}
		<button
			bind:this={ref}
			data-slot="button"
			class={cn(buttonVariants({ variant, size }), className)}
			{type}
			{disabled}
			{...merged}
		>
			{@render children?.()}
		</button>
	{/if}
{/snippet}

{#if tooltipText !== undefined}
	<Tooltip.Root>
		<Tooltip.Trigger>
			{#snippet child({ props })}
				{@render control(props)}
			{/snippet}
		</Tooltip.Trigger>
		<Tooltip.Portal>
			<Tooltip.Content side={tooltipSide}>{tooltipText}</Tooltip.Content>
		</Tooltip.Portal>
	</Tooltip.Root>
{:else}
	{@render control({})}
{/if}