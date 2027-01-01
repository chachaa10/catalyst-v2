<script lang="ts" generics="T = never">
	import { hasContext } from "svelte";
	import { Tooltip as TooltipPrimitive } from "bits-ui";

	import { tooltipProviderContext } from "./tooltip-context.js";

	let { open = $bindable(false), ...restProps }: TooltipPrimitive.RootProps<T> = $props();

	const hasProvider = hasContext(tooltipProviderContext);
</script>

{#if hasProvider}
	<TooltipPrimitive.Root bind:open {...restProps} />
{:else}
	<TooltipPrimitive.Provider>
		<TooltipPrimitive.Root bind:open {...restProps} />
	</TooltipPrimitive.Provider>
{/if}
