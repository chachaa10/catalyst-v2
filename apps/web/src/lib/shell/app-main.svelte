<script lang="ts">
	import type { Snippet } from "svelte";

	interface Props {
		beforeContent?: Snippet | undefined;
		children: Snippet;
		class?: string | undefined;
		contentId: string;
		contentKey?: string | undefined;
		entryClass?: string | undefined;
	}

	let {
		beforeContent,
		children,
		class: className = "",
		contentId,
		contentKey,
		entryClass,
	}: Props = $props();
</script>

<main
	id={contentId}
	data-slot="app-main"
	class="w-full min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 {className}"
>
	{@render beforeContent?.()}
	{#key contentKey ?? ""}
		{#if entryClass}
			<div class={entryClass}>{@render children()}</div>
		{:else}
			{@render children()}
		{/if}
	{/key}
</main>
