<script lang="ts">
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { IconSvgElement } from "@hugeicons/svelte";
	import type { Snippet } from "svelte";

	interface Props {
		class?: string | undefined;
		description?: string | undefined;
		icon?: IconSvgElement | undefined;
		title: string;
		children?: Snippet | undefined;
	}

	let { class: className = "", description, icon, title, children }: Props = $props();
</script>

<div
	data-slot="page-header"
	class="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 {className}"
>
	<div class="flex min-w-0 items-start gap-3">
		{#if icon}
			<span
				aria-hidden="true"
				class="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary"
			>
				<HugeiconsIcon icon={icon} class="size-5" aria-hidden="true" />
			</span>
		{/if}
		<div class="min-w-0">
			<h1 class="text-2xl leading-8 font-semibold tracking-tight text-foreground">
				{title}
			</h1>
			{#if description}
				<p class="mt-1 max-w-3xl text-sm leading-5 text-muted-foreground">
					{description}
				</p>
			{/if}
		</div>
	</div>
	{#if children}
		<div data-slot="page-header-actions" class="flex flex-wrap items-center gap-2">
			{@render children()}
		</div>
	{/if}
</div>
