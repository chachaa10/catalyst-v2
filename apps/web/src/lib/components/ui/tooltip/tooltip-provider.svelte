<script lang="ts">
	import { setContext } from "svelte";
	import { Tooltip as TooltipPrimitive } from "bits-ui";

	import { tooltipProviderContext } from "./tooltip-context.js";

	let { delayDuration = 0, ...restProps }: TooltipPrimitive.ProviderProps = $props();

	setContext(tooltipProviderContext, true);
</script>

<TooltipPrimitive.Provider {delayDuration} {...restProps} />
