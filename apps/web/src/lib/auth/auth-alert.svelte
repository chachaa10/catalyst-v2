<script lang="ts">
	import { cn } from "#lib/utils.js";
	import type { Snippet } from "svelte";

	type Tone = "danger" | "success" | "warning";

	interface Props {
		children: Snippet;
		class?: string;
		tone?: Tone;
	}

	let { children, class: className, tone = "danger" }: Props = $props();

	const tones: Record<Tone, string> = {
		danger:
			"border-state-danger-ink/40 bg-state-danger-soft text-state-danger-ink",
		success:
			"border-state-success-ink/40 bg-state-success-soft text-state-success-ink",
		warning:
			"border-state-warning-ink/40 bg-state-warning-soft text-state-warning-ink",
	};
</script>

<p
	data-auth-alert="true"
	role={tone === "danger" ? "alert" : "status"}
	tabindex="-1"
	class={cn(
		"rounded-lg border px-3.5 py-3 text-sm leading-5 outline-none focus-visible:ring-2 focus-visible:ring-ring",
		tones[tone],
		className
	)}
>
	{@render children()}
</p>
