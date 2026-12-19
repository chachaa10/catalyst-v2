<script lang="ts">
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatStudentDate } from "#lib/features/student/format.ts";

	import { ojtPlacementTone } from "./display.ts";
	import type { OjtPlacementRecordRowView } from "./types.ts";

	interface Props {
		item: OjtPlacementRecordRowView;
	}

	let { item }: Props = $props();

	const heading = $derived(item.isOngoing ? "Current placement" : "Latest placement");
</script>

<section
	class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
	aria-labelledby="ojt-current-placement-heading"
>
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div class="flex min-w-0 items-start gap-3">
			<span
				class="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-primary/5 text-primary"
				aria-hidden="true"
			>
				<HugeiconsIcon icon={Building02Icon} class="size-5" />
			</span>
			<div class="min-w-0">
				<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
					{heading}
				</p>
				<h2
					id="ojt-current-placement-heading"
					class="mt-0.5 text-xl leading-7 font-semibold break-words text-foreground"
				>
					{item.companyName}
				</h2>
				<p class="mt-0.5 text-sm break-words text-foreground">
					{item.positionTitle}
				</p>
				<p class="mt-1 text-xs break-words text-muted-foreground">
					{item.programName} ({item.programCode}){#if item.sectionName}{" · "}{item.sectionName}{/if}
				</p>
			</div>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<StatusBadge
				label={item.statusLabel}
				tone={ojtPlacementTone(item.statusKey)}
			/>
			<StatusBadge label={item.sourceLabel} tone="neutral" />
		</div>
	</div>

	<dl class="grid gap-x-6 gap-y-3 border-t border-border pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				OJT adviser
			</dt>
			<dd class="mt-1 font-medium break-words">
				{item.adviserName || "Not set"}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Official start date
			</dt>
			<dd class="mt-1 font-medium">
				{formatStudentDate(item.officialStartDate)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Official completion date
			</dt>
			<dd class="mt-1 font-medium">
				{formatStudentDate(item.officialCompletionDate)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Completion
			</dt>
			<dd class="mt-1 font-medium break-words">{item.completion.label}</dd>
		</div>
	</dl>
</section>
