<script lang="ts">
	import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";

	interface Props {
		kind: "empty" | "error";
		title: string;
		description?: string | undefined;
		href?: string | undefined;
		actionLabel?: string | undefined;
	}

	let { kind, title, description, href, actionLabel }: Props = $props();

	const Icon = $derived(kind === "error" ? TriangleAlertIcon : InboxIcon);
</script>

<div
	class="flex items-start gap-3 rounded-[14px] border px-4 py-3.5 {kind === 'error'
		? 'border-state-danger-ink/40 bg-state-danger-soft'
		: 'border-border bg-card'}"
	role={kind === "error" ? "alert" : undefined}
>
	<HugeiconsIcon
		icon={Icon}
		class={`mt-0.5 size-[18px] shrink-0 ${kind === "error" ? "text-state-danger-ink" : "text-muted-foreground"}`}
		aria-hidden="true"
	/>
	<div class="min-w-0">
		<p class="font-medium text-foreground">{title}</p>
		{#if description}
			<p class="mt-0.5 max-w-xl text-sm text-muted-foreground">{description}</p>
		{/if}
		{#if href && actionLabel}
			<Button variant="outline" size="sm" class="mt-2.5" {href}>{actionLabel}</Button>
		{/if}
	</div>
</div>
