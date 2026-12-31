<script lang="ts">
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStudentDate, studentStatusLabel } from "#lib/features/student/format.ts";

	import type {
		PlacementDetailView,
		PlacementStageKey,
	} from "./types.ts";

	interface Props {
		view: PlacementDetailView;
	}

	let { view }: Props = $props();

	const stageTones: Record<
		PlacementStageKey,
		"success" | "warning" | "danger" | "active" | "neutral" | "attention"
	> = {
		active: "active",
		awaiting_clearance: "attention",
		cancelled: "neutral",
		cleared_to_start: "success",
		completed: "success",
		on_hold: "warning",
		pending_completion_review: "active",
		pending_requirements: "warning",
		terminated: "danger",
	};

	const stageTone = $derived(stageTones[view.stageKey]);

	const arrangementLabel = $derived(
		view.workArrangement === null
			? "Not set"
			: studentStatusLabel(view.workArrangement)
	);
</script>

<section
	class="flex flex-col gap-5 rounded-xl border border-border bg-card p-4 sm:p-5"
	aria-labelledby="placement-company-heading"
>
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div class="min-w-0">
			<div class="flex items-center gap-2 text-muted-foreground">
				<HugeiconsIcon
					icon={Building02Icon}
					class="size-4 shrink-0"
					aria-hidden="true"
				/>
				<p class="text-xs font-medium tracking-wide uppercase">
					Current placement
				</p>
			</div>
			<h2
				id="placement-company-heading"
				class="mt-1 text-xl leading-7 font-semibold break-words"
			>
				{view.companyName}
			</h2>
			<p class="mt-0.5 text-sm text-muted-foreground break-words">
				{view.positionTitle}
			</p>
			<p class="mt-1 text-xs text-muted-foreground break-words">
				{view.programName} ({view.programCode})
				{#if view.sectionName}
					· {view.sectionName}
				{/if}
			</p>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<StatusBadge label={view.stageLabel} tone={stageTone} />
			<StatusBadge
				label={view.source === "external"
					? "External placement"
					: "Portal placement"}
				tone="neutral"
			/>
		</div>
	</div>

	<dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Company supervisor
			</dt>
			<dd class="mt-1 text-sm font-medium break-words">
				{view.supervisorName ?? "Not set"}
			</dd>
			{#if view.supervisorContact}
				<dd class="text-xs text-muted-foreground break-words">
					{view.supervisorContact}
				</dd>
			{/if}
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				OJT adviser
			</dt>
			<dd class="mt-1 text-sm font-medium break-words">
				{view.adviserName.length > 0 ? view.adviserName : "Not set"}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Official start date
			</dt>
			<dd class="mt-1 text-sm font-medium">
				{formatStudentDate(view.officialStartDate)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Official end date
			</dt>
			<dd class="mt-1 text-sm font-medium">
				{formatStudentDate(view.officialCompletionDate)}
			</dd>
		</div>
		<div class="min-w-0 sm:col-span-2">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Schedule
			</dt>
			<dd class="mt-1 text-sm font-medium break-words">
				{view.schedule ?? "Not set"}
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
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Work arrangement
			</dt>
			<dd class="mt-1 text-sm font-medium">{arrangementLabel}</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Placement status
			</dt>
			<dd class="mt-1 text-sm font-medium">
				{studentStatusLabel(view.status)}
			</dd>
		</div>
		{#if view.completedAt}
			<div class="min-w-0">
				<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
					Completed
				</dt>
				<dd class="mt-1 text-sm font-medium">
					{formatStudentDate(view.completedAt)}
				</dd>
			</div>
		{/if}
		{#if view.endedAt}
			<div class="min-w-0">
				<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
					Ended
				</dt>
				<dd class="mt-1 text-sm font-medium">
					{formatStudentDate(view.endedAt)}
				</dd>
			</div>
		{/if}
		{#if view.endReason}
			<div class="min-w-0 sm:col-span-2">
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
