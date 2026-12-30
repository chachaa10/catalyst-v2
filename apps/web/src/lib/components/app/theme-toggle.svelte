<script lang="ts">
	import Moon01Icon from "@hugeicons/core-free-icons/Moon01Icon";
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { mode, toggleMode } from "mode-watcher";

	import { Button } from "#lib/components/ui/button/index.js";

	interface Props {
		class?: string;
		variant?: "ghost" | "outline";
	}

	let { class: className = "", variant = "outline" }: Props = $props();
</script>

<Button
	type="button"
	{variant}
	size="icon"
	onclick={toggleMode}
	aria-label={mode.current === "dark" ? "Switch to light theme" : "Switch to dark theme"}
	class={className}
>
	{#if mode.current === "dark"}
		<HugeiconsIcon icon={Sun01Icon} class="size-5" aria-hidden="true" />
	{:else}
		<HugeiconsIcon icon={Moon01Icon} class="size-5" aria-hidden="true" />
	{/if}
</Button>
