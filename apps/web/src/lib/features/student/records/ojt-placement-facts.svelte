<script lang="ts">
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStudentDate, formatStudentDateTime } from "#lib/features/student/format.ts";

	import { ojtPlacementTone } from "./display.ts";
	import type { OjtRecordsDetailView } from "./types.ts";

	interface Props {
		view: OjtRecordsDetailView;
	}

	let { view }: Props = $props();

	const arrangementLabel = $derived.by(() => {
		if (view.workArrangement === null) {
			return "Not set";
		}

		if (view.workArrangement === "onsite") {
			return "Onsite";
		}

		return view.workArrangement;
	});
</script>

<section
	class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
	aria-labelledby="ojt-placement-facts-heading"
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
				<h2 id="ojt-placement-facts-heading" class="text-lg font-semibold">
					Placement details
				</h2>
				<p class="mt-0.5 text-sm text-muted-foreground">
					Placement identity, official dates and supervision.
				</p>
			</div>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<StatusBadge
				label={view.placement.statusLabel}
				tone={ojtPlacementTone(view.placement.statusKey)}
			/>
			<StatusBadge label={view.placement.sourceLabel} tone="neutral" />
		</div>
	</div>

	<dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Student
			</dt>
			<dd class="mt-1 text-sm font-medium break-words">
				{view.studentName || "Not set"}
			</dd>
			<dd class="text-xs break-words text-muted-foreground">
				{view.placement.programName} ({view.placement.programCode}){#if view.placement.sectionName} · {view.placement.sectionName}{/if}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				OJT adviser
			</dt>
			<dd class="mt-1 text-sm font-medium break-words">
				{view.placement.adviserName || "Not set"}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Company supervisor
			</dt>
			<dd class="mt-1 text-sm font-medium break-words">
				{view.supervisorName ?? "Not set"}
			</dd>
			{#if view.supervisorContact}
				<dd class="text-xs break-words text-muted-foreground">
					{view.supervisorContact}
				</dd>
			{/if}
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Official start date
			</dt>
			<dd class="mt-1 text-sm font-medium">
				{formatStudentDate(view.placement.officialStartDate)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Official completion date
			</dt>
			<dd class="mt-1 text-sm font-medium">
				{formatStudentDate(view.placement.officialCompletionDate)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Completion recorded
			</dt>
			<dd class="mt-1 text-sm font-medium">
				{view.completedAt === null
					? "Not recorded"
					: formatStudentDateTime(view.completedAt)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Confirmed
			</dt>
			<dd class="mt-1 text-sm font-medium">
				{formatStudentDateTime(view.confirmedAt)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Deployed
			</dt>
			<dd class="mt-1 text-sm font-medium">
				{view.deployedAt === null
					? "Not recorded"
					: formatStudentDateTime(view.deployedAt)}
			</dd>
		</div>
		{#if view.endedAt}
			<div class="min-w-0">
				<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
					Ended
				</dt>
				<dd class="mt-1 text-sm font-medium">
					{formatStudentDateTime(view.endedAt)}
				</dd>
			</div>
		{/if}
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Work arrangement
			</dt>
			<dd class="mt-1 text-sm font-medium break-words">
				{arrangementLabel}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Work location
			</dt>
			<dd class="mt-1 text-sm font-medium break-words">
				{view.workLocation ?? "Not set"}
			</dd>
		</div>
		<div class="min-w-0 sm:col-span-2 lg:col-span-3">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Schedule
			</dt>
			<dd class="mt-1 text-sm font-medium break-words">
				{view.schedule ?? "Not set"}
			</dd>
		</div>
		{#if view.endReason}
			<div class="min-w-0 sm:col-span-2 lg:col-span-3">
				<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
					End reason
				</dt>
				<dd class="mt-1 text-sm font-medium break-words">
					{view.endReason}
				</dd>
			</div>
		{/if}
	</dl>
</section>
