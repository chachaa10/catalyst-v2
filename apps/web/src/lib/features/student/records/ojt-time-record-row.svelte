<script lang="ts">
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStudentDate, formatStudentMinutes } from "#lib/features/student/format.ts";

	import { formatManilaTime, ojtTimeRecordTone } from "./display.ts";
	import type { OjtDailyRecordView } from "./types.ts";

	interface Props {
		record: OjtDailyRecordView;
	}

	let { record }: Props = $props();

	const renderedLabel = $derived(
		record.renderedMinutes === null
			? "Minutes not rendered"
			: formatStudentMinutes(record.renderedMinutes)
	);
</script>

<li class="flex flex-col gap-2 px-4 py-3 sm:px-5">
	<div class="flex flex-wrap items-start justify-between gap-2">
		<div class="min-w-0">
			<p class="font-mono text-sm font-medium text-foreground">
				{formatStudentDate(record.workDate)}
			</p>
			<p class="mt-0.5 text-sm break-words text-muted-foreground">
				{formatManilaTime(record.timeIn)} to {formatManilaTime(record.timeOut)}
				· Break {record.breakMinutes} min
			</p>
		</div>
		<div class="flex flex-wrap items-center gap-1.5">
			{#if record.isCorrection}
				<StatusBadge label="Correction" tone="warning" />
			{/if}
			<StatusBadge
				label={record.statusLabel}
				tone={ojtTimeRecordTone(record.statusKey)}
			/>
		</div>
	</div>

	<div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
		<span class="font-mono font-medium text-foreground">{renderedLabel}</span>
		<span
			class={record.counted
				? "text-state-success-ink"
				: "text-muted-foreground"}
		>
			{record.counted
				? "Counted toward official hours"
				: "Not counted toward official hours"}
		</span>
		{#if record.revisedFromSlug}
			<span class="text-muted-foreground">
				Replaces {record.revisedFromSlug}
				{#if record.revisedFromDate}
					({formatStudentDate(record.revisedFromDate)})
				{/if}
			</span>
		{/if}
	</div>

	{#if record.reviewReason}
		<p
			class="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-5 break-words text-muted-foreground"
		>
			Adviser note: {record.reviewReason}
		</p>
	{/if}
</li>
