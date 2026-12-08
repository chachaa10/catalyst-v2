<script lang="ts">
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";

	let {
		ref = $bindable(null),
		value = $bindable(""),
		onValueChange,
		children,
	}: {
		ref?: HTMLElement | null;
		value: string;
		onValueChange?: (next: string) => void;
		children?: Snippet;
	} = $props();

	const changeProps = $derived(
		onValueChange === undefined ? {} : { onValueChange }
	);
</script>

<DropdownMenuPrimitive.RadioGroup
	bind:ref
	bind:value
	{...changeProps}
	data-slot="dropdown-menu-radio-group"
>
	{@render children?.()}
</DropdownMenuPrimitive.RadioGroup>
