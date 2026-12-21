<script lang="ts">
	import type { Snippet } from "svelte";

	interface Props {
		children?: Snippet;
		description?: string;
		title: string;
	}

	let { title, description, children }: Props = $props();
</script>

<div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
	<div class="min-w-0">
		<h1 class="text-[26px] leading-8 font-semibold tracking-tight text-foreground">
			{title}
		</h1>
		{#if description}
			<p class="mt-1 max-w-3xl text-sm leading-5 text-muted-foreground">{description}</p>
		{/if}
	</div>
	{#if children}
		<div class="flex flex-wrap items-center gap-2">{@render children()}</div>
	{/if}
</div>
