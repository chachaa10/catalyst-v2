<script lang="ts">
	import { Button } from "@ui-sdk/svelte/button";

	interface Props {
		kind: "empty" | "error";
		title: string;
		description?: string;
		href?: string;
		actionLabel?: string;
	}

	let { kind, title, description, href, actionLabel }: Props = $props();
</script>

<div
	class="flex flex-col items-start gap-2 rounded-xl border border-dashed px-4 py-8 {kind ===
	'error'
		? 'border-state-danger-ink/40 bg-state-danger-soft'
		: 'border-border bg-card'}"
	role={kind === "error" ? "alert" : undefined}
>
	<p class="font-medium text-foreground">{title}</p>
	{#if description}
		<p class="max-w-xl text-sm text-muted-foreground">{description}</p>
	{/if}
	{#if href && actionLabel}
		<Button>
			{#snippet render({ props })}
				<a {...props} {href}>{actionLabel}</a>
			{/snippet}
		</Button>
	{/if}
</div>
