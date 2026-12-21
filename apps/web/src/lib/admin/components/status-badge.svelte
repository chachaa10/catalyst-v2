<script lang="ts">
	import { toneForStatus } from "#lib/admin/format.ts";
	import type { StatusTone } from "#lib/components/app/types.ts";

	interface Props {
		label: string;
		tone?: StatusTone;
	}

	let { label, tone }: Props = $props();

	const tones: Record<StatusTone, string> = {
		active: "border-state-info-ink/30 bg-state-info-soft text-state-info-ink",
		attention:
			"border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink",
		danger: "border-state-danger-ink/30 bg-state-danger-soft text-state-danger-ink",
		neutral:
			"border-state-neutral-ink/30 bg-state-neutral-soft text-state-neutral-ink",
		success:
			"border-state-success-ink/30 bg-state-success-soft text-state-success-ink",
		warning:
			"border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink",
	};

	const resolved = $derived(tone ?? toneForStatus(label));
</script>

<span
	class="inline-flex h-6 w-fit shrink-0 items-center rounded-full border px-2 text-xs font-medium {tones[
		resolved
	]}"
>
	{label}
</span>
